//! HTTP API для редактора.
//!
//! ```text
//! GET    /healthz                              проверка, без токена
//! GET    /api/v1/projects                      список
//! POST   /api/v1/projects                      новый: {"name", "width", "height", "indexed", "palette"?, "layer"?}
//! POST   /api/v1/projects/import?name=&layer=  из файла .yopix, .aseprite, PNG или GIF: тело запроса это сам файл
//! GET    /api/v1/projects/{id}                 описание без пикселей
//! DELETE /api/v1/projects/{id}                 в корзину
//! GET    /api/v1/projects/{id}/file            файл .yopix
//! PUT    /api/v1/projects/{id}/file?revision=&key=     заменить рисунок целиком
//! GET    /api/v1/projects/{id}/preview?frame=&scale=   PNG
//! POST   /api/v1/projects/{id}/export          {"format": …} → файл
//! POST   /api/v1/projects/{id}/commands        {"revision", "commands", "dry_run"?, "key"?}
//! POST   /api/v1/projects/{id}/undo, /redo     {"revision", "key"?}
//! GET    /api/v1/events                        поток изменений (SSE)
//! *      /mcp                                  MCP, Streamable HTTP
//! GET    /files/{ключ}/{имя}                   файл, выгруженный через MCP; ключ живёт 15 минут
//! PUT    /uploads/{ключ}                       файл для загрузки через MCP; ключ живёт 15 минут
//! ```
//!
//! Ошибка: `{"error": {"code", "message", "command", "revision"}}`. Не та версия: 409, в `revision` нынешняя.

use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, FromRequest, FromRequestParts, Path, Query, Request, State};
use axum::http::request::Parts;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::sse::{self, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{middleware, Json, Router};
use serde::de::DeserializeOwned;
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::sync::Semaphore;
use tokio_stream::wrappers::errors::BroadcastStreamRecvError;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::{Stream, StreamExt};
use yopix_core::{ColorMode, Hex};
use yopix_files::export::bundle;
use yopix_files::{Export, Exported};

use crate::config::Config;
use crate::guard::{protect, Guard};
use crate::links::Links;
use crate::mcp;
use crate::projects::{Batch, New, ProjectId, Projects};
use crate::Problem;

/// Сколько тяжёлых запросов считаем одновременно: каждый может занять десятки мегабайт.
const AT_ONCE: usize = 3;

/// Общее для всех запросов.
#[derive(Clone)]
pub struct App {
    projects: Arc<Projects>,
    busy: Arc<Semaphore>,
}

impl App {
    pub fn new(projects: Arc<Projects>) -> Self {
        App { projects, busy: Arc::new(Semaphore::new(AT_ONCE)) }
    }

    /// Выполняет работу с рисунками, не задерживая остальные запросы.
    pub async fn run<T: Send + 'static>(&self, work: impl FnOnce(&Projects) -> Result<T, Problem> + Send + 'static) -> Result<T, Problem> {
        let gone = |_| Problem::new(StatusCode::INTERNAL_SERVER_ERROR, "internal", "Сервер не справился с запросом");
        let permit = self.busy.clone().acquire_owned().await.map_err(|_| gone(()))?;
        let projects = self.projects.clone();
        let done = tokio::task::spawn_blocking(move || {
            let _permit = permit;   // место освобождается, когда работа закончена, даже если ответа уже не ждут
            work(&projects)
        });
        done.await.map_err(|error| {
            tracing::error!("работа с рисунком прервалась: {error}");
            gone(())
        })?
    }
}

/// Все адреса сервера.
pub fn router(config: &Config, projects: Arc<Projects>) -> Router {
    let guard = Arc::new(Guard::new(config.token.clone(), config.origins.clone()));
    let one = Router::new()
        .route("/", get(describe).delete(remove))
        .route("/file", get(file).put(replace))
        .route("/preview", get(preview))
        .route("/export", post(make_export))
        .route("/commands", post(apply))
        .route("/undo", post(undo))
        .route("/redo", post(redo));
    let api = Router::new()
        .route("/projects", get(list).post(create))
        .route("/projects/import", post(import))
        .nest("/projects/{id}", one)
        .route("/events", get(events))
        .fallback(|| async { Problem::new(StatusCode::NOT_FOUND, "unknown_address", "Такого адреса нет") });
    let app = App::new(projects);
    let links = Arc::new(Links::new(config.public_url.clone()));
    Router::new()
        .nest("/api/v1", api)
        .route_service("/mcp", mcp::service(config, app.clone(), links.clone()))
        .layer(DefaultBodyLimit::max(config.max_body))
        .layer(middleware::from_fn_with_state(guard, protect))
        .route("/files/{key}/{name}", get(download).with_state(links.clone()))
        .route("/uploads/{key}", put(upload).layer(DefaultBodyLimit::max(config.max_body)).with_state(links))
        .route("/healthz", get(|| async { "yopix-server ok\n" }))
        .with_state(app)
}

/// JSON в теле. Свой, чтобы ошибка была в общем виде.
struct Body<T>(T);

impl<S: Send + Sync, T: DeserializeOwned> FromRequest<S> for Body<T> {
    type Rejection = Problem;

    async fn from_request(request: Request, state: &S) -> Result<Self, Problem> {
        let bytes = whole(request, state).await?;
        serde_json::from_slice(&bytes).map(Body).map_err(|error| Problem::bad("bad_request", format!("Непонятный запрос: {error}")))
    }
}

/// Тело запроса целиком; слишком большое это понятная ошибка.
async fn whole<S: Send + Sync>(request: Request, state: &S) -> Result<Bytes, Problem> {
    Bytes::from_request(request, state).await.map_err(|error| Problem::new(error.status(), "bad_body", "Запрос слишком большой или оборвался"))
}

/// Номер рисунка из адреса.
struct Id(ProjectId);

impl<S: Send + Sync> FromRequestParts<S> for Id {
    type Rejection = Problem;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Problem> {
        let Path(text) = Path::<String>::from_request_parts(parts, state).await.map_err(|_| Problem::no_project())?;
        ProjectId::parse(&text).map(Id).ok_or_else(Problem::no_project)
    }
}

/// Имя клиента из заголовка X-Client: по нему редактор узнаёт в потоке событий свои изменения.
fn client(headers: &HeaderMap) -> String {
    headers.get("x-client").and_then(|v| v.to_str().ok()).unwrap_or_default().chars().take(64).collect()
}

/// Имя файла для ссылки и заголовка: русские буквы в процентной кодировке.
pub fn encoded(name: &str) -> String {
    name.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

fn attachment(file: Exported) -> Response {
    let encoded = encoded(&file.name);
    ([(header::CONTENT_TYPE, file.mime.to_string()), (header::CONTENT_DISPOSITION, format!("attachment; filename*=UTF-8''{encoded}"))], file.bytes).into_response()
}

type Reply<T = Json<Value>> = Result<T, Problem>;

/// Отдаёт выгруженный файл. Токен не нужен: ключ в ссылке случайный и скоро перестанет работать.
async fn download(State(links): State<Arc<Links>>, Path((key, _)): Path<(String, String)>) -> Reply<Response> {
    let file = links.file(&key).ok_or_else(Problem::no_link)?;
    Ok(attachment(Exported { name: file.name.clone(), mime: file.mime, bytes: file.bytes.clone() }))
}

async fn upload(State(links): State<Arc<Links>>, Path(key): Path<String>, request: Request) -> Reply {
    links.expects(&key).then_some(()).ok_or_else(Problem::no_link)?;    // до чтения тела: чужому незачем его принимать
    let bytes = whole(request, &()).await?;
    let size = bytes.len();
    links.receive(&key, bytes.to_vec())?;
    Ok(Json(json!({ "ok": true, "bytes": size })))
}

async fn list(State(app): State<App>) -> Reply {
    app.run(|projects| Ok(Json(json!(projects.list())))).await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Create {
    name: String,
    width: u32,
    height: u32,
    #[serde(default)]
    indexed: bool,
    #[serde(default)]
    palette: Vec<Hex>,
    #[serde(default = "first_layer")]
    layer: String,
}

fn first_layer() -> String {
    "Слой 1".into()
}

async fn create(State(app): State<App>, Body(new): Body<Create>) -> Reply {
    let mode = if new.indexed { ColorMode::Indexed { transparent: 0 } } else { ColorMode::Rgba };
    let palette = new.palette.into_iter().map(|hex| hex.0).collect();
    let new = New { name: new.name, width: new.width, height: new.height, mode, palette, layer: new.layer };
    app.run(move |projects| Ok(Json(json!(projects.create(new)?)))).await
}

#[derive(Deserialize)]
struct Import {
    #[serde(default)]
    name: String,
    #[serde(default = "first_layer")]
    layer: String,
}

async fn import(State(app): State<App>, Query(ask): Query<Import>, request: Request) -> Reply {
    let bytes = whole(request, &()).await?;
    app.run(move |projects| Ok(Json(json!(projects.import(&bytes, &ask.name, &ask.layer, None)?)))).await
}

async fn describe(State(app): State<App>, Id(id): Id) -> Reply {
    app.run(move |projects| Ok(Json(projects.info(id)?))).await
}

async fn remove(State(app): State<App>, Id(id): Id) -> Reply {
    app.run(move |projects| projects.delete(id).map(|()| Json(json!({ "ok": true })))).await
}

async fn file(State(app): State<App>, Id(id): Id) -> Reply<Response> {
    app.run(move |projects| Ok(attachment(bundle(projects.export(id, &Export::Yopix)?)?))).await
}

async fn replace(State(app): State<App>, Id(id): Id, Query(at): Query<At>, request: Request) -> Reply {
    let by = client(request.headers());
    let bytes = whole(request, &()).await?;
    app.run(move |projects| Ok(Json(json!(projects.replace(id, at.revision, at.key, by, &bytes)?)))).await
}

#[derive(Deserialize)]
struct Preview {
    frame: Option<u32>,
    scale: Option<u32>,
}

async fn preview(State(app): State<App>, Id(id): Id, Query(ask): Query<Preview>) -> Reply<Response> {
    let what = Export::Png { frame: ask.frame, layer: None, scale: ask.scale.unwrap_or(1) };
    app.run(move |projects| Ok(attachment(bundle(projects.export(id, &what)?)?))).await
}

async fn make_export(State(app): State<App>, Id(id): Id, Body(what): Body<Export>) -> Reply<Response> {
    app.run(move |projects| Ok(attachment(bundle(projects.export(id, &what)?)?))).await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Apply {
    revision: u64,
    commands: Value,
    #[serde(default)]
    dry_run: bool,
    key: Option<String>,
}

async fn apply(State(app): State<App>, Id(id): Id, headers: HeaderMap, Body(ask): Body<Apply>) -> Reply {
    let batch = Batch { revision: ask.revision, commands: ask.commands, dry_run: ask.dry_run, key: ask.key, by: client(&headers) };
    app.run(move |projects| Ok(Json(json!(projects.apply(id, batch)?)))).await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct At {
    revision: u64,
    key: Option<String>,
}

async fn undo(State(app): State<App>, Id(id): Id, headers: HeaderMap, Body(at): Body<At>) -> Reply {
    app.run(move |projects| Ok(Json(json!(projects.undo(id, at.revision, at.key, client(&headers))?)))).await
}

async fn redo(State(app): State<App>, Id(id): Id, headers: HeaderMap, Body(at): Body<At>) -> Reply {
    app.run(move |projects| Ok(Json(json!(projects.redo(id, at.revision, at.key, client(&headers))?)))).await
}

/// Поток изменений. Если клиент не успевал читать и часть пропала, приходит `{"event": "missed"}`: пора перечитать всё.
async fn events(State(app): State<App>) -> Sse<impl Stream<Item = Result<sse::Event, Infallible>>> {
    let hello = tokio_stream::once(json!({ "event": "hello" }));
    let changes = BroadcastStream::new(app.projects.subscribe()).map(|event| match event {
        Ok(event) => json!(event),
        Err(BroadcastStreamRecvError::Lagged(_)) => json!({ "event": "missed" }),
    });
    Sse::new(hello.chain(changes).map(|value| Ok(sse::Event::default().data(value.to_string())))).keep_alive(KeepAlive::new().interval(Duration::from_secs(20)))
}
