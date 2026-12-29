//! MCP: инструменты, через которые Claude видит и меняет рисунки.
//!
//! Все правки идут одним инструментом `apply_batch` с командами ядра: их те же шлёт редактор. Остальные инструменты
//! смотрят, считают и переносят файлы. Состояния у соединения нет: каждый вызов называет рисунок сам.

mod prompts;
mod schema;

use std::sync::Arc;

use base64::prelude::{Engine, BASE64_STANDARD};
use rmcp::handler::server::router::tool::ToolRouter;
use rmcp::handler::server::wrapper::Parameters;
use rmcp::model::{
    CallToolResult, ContentBlock, GetPromptRequestParams, GetPromptResponse, GetPromptResult, ListPromptsResult, ListResourceTemplatesResult, ListResourcesResult,
    PaginatedRequestParams, Prompt, PromptArgument, PromptMessage, ReadResourceRequestParams, ReadResourceResponse, ReadResourceResult, Resource, ResourceContents,
    ResourceTemplate, Role, ServerCapabilities, ServerConfig,
};
use rmcp::service::RequestContext;
use rmcp::transport::streamable_http_server::session::never::NeverSessionManager;
use rmcp::transport::streamable_http_server::{StreamableHttpServerConfig, StreamableHttpService};
use rmcp::{tool, tool_handler, tool_router, ErrorData, RoleServer, ServerHandler};
use schemars::JsonSchema;
use serde::Deserialize;
use serde_json::{json, Value};
use yopix_core::{analyze, repeats, rows, seams, ColorMode, Command, Document, FrameId, Hex, LayerId, Rect, TagId, TilesetId};
use yopix_files::export::duration;
use yopix_files::view::{contact_sheet, show, show_tiles, Backdrop, View};
use yopix_files::{Cut, Export, Exported};

use crate::api::App;
use crate::config::Config;
use crate::links::Links;
use crate::projects::{Batch, New, ProjectId, Projects};
use crate::Problem;

/// Под этим именем изменения Claude видны в редакторе.
const NAME: &str = "claude";
const GUIDE: &str = include_str!("../../docs/drawing.md");
const COMMANDS: &str = include_str!("../../docs/commands.md");
/// Самая большая область для `read_pixels`: дальше строки занимают весь ответ.
const MAX_READ: u64 = 128 * 128;
/// Сколько Cel перечислять в описании.
const MAX_CELS: usize = 300;

/// Сервис для адреса `/mcp`. Токен и сайт уже проверены до него.
pub fn service(config: &Config, app: App, links: Arc<Links>) -> StreamableHttpService<Studio, NeverSessionManager> {
    let mut http = StreamableHttpServerConfig::default();
    http.legacy_session_mode = false;
    http.json_response = true;
    http.max_request_body_bytes = config.max_body;
    let host = config.public_url.split("//").nth(1).and_then(|rest| rest.split('/').next()).unwrap_or_default();
    http.allowed_hosts = ["localhost", "127.0.0.1", host].map(String::from).to_vec();
    let mut tool_router = Studio::tool_router();
    for route in tool_router.map.values_mut() {
        schema::slim(Arc::make_mut(&mut route.attr.input_schema));
    }
    let studio = Studio { app, links, tool_router };
    StreamableHttpService::new(move || Ok(studio.clone()), Arc::new(NeverSessionManager::default()), http)
}

#[derive(Clone)]
pub struct Studio {
    app: App,
    links: Arc<Links>,
    tool_router: ToolRouter<Self>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Target {
    /// Номер рисунка из list_projects.
    project: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Create {
    name: String,
    /// Ширина в пикселях.
    width: u32,
    height: u32,
    /// Цвета по порядку. В индексном режиме первый это прозрачный: "#00000000".
    #[serde(default)]
    #[schemars(with = "Vec<Hex>")]
    palette: Vec<Hex>,
    /// Индексный режим: рисовать можно только цветами палитры, а смена цвета в палитре перекрашивает рисунок.
    #[serde(default)]
    indexed: bool,
    /// Имя первого слоя. Он получает номер 2, а первый кадр номер 1.
    layer: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Duplicate {
    project: String,
    /// Имя копии.
    name: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Apply {
    project: String,
    /// Версия, которую вы видели последней.
    revision: u64,
    /// Команды по порядку, до 512 за раз.
    #[schemars(with = "Vec<Command>")]
    commands: Value,
    /// Только проверить, выполнится ли пакет.
    #[serde(default)]
    dry_run: bool,
    /// Любая уникальная строка. Повтор с ней не выполнит пакет второй раз, а вернёт прежний ответ.
    key: Option<String>,
    /// Сразу показать результат: те же поля, что у preview. {} показывает весь первый кадр.
    view: Option<View>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Steps {
    project: String,
    /// Версия, которую вы видели последней.
    revision: u64,
    /// Сколько пакетов, по умолчанию один.
    steps: Option<u32>,
}

#[derive(Deserialize, JsonSchema)]
struct Preview {
    project: String,
    #[serde(flatten)]
    view: View,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct PreviewAnimation {
    project: String,
    /// Номер тега; без него все кадры.
    tag: Option<u32>,
    /// Во сколько раз увеличить; без него подбирается само.
    scale: Option<u32>,
    /// Цвет фона под прозрачным.
    #[schemars(with = "Option<Hex>")]
    background: Option<Backdrop>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ReadPixels {
    project: String,
    /// Номер кадра; без него первый.
    frame: Option<u32>,
    /// Только один слой; без него готовая картинка.
    layer: Option<u32>,
    /// Часть холста [x, y, ширина, высота], до 16384 пикселей.
    region: [u32; 4],
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Inspect {
    project: String,
    /// Номер кадра; без него первый.
    frame: Option<u32>,
    /// Только один слой; без него готовая картинка.
    layer: Option<u32>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct InspectAnimation {
    project: String,
    /// Номер тега; без него все кадры.
    tag: Option<u32>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ImportFile {
    /// Файл .yopix, .aseprite, PNG или GIF в base64: годится для маленьких.
    data: Option<String>,
    /// Ключ из prepare_upload, если файл отправлен по ссылке.
    upload: Option<String>,
    /// Имя рисунка.
    name: String,
    /// Разрезать PNG на кадры одинакового размера.
    cut: Option<Cut>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct PlaceImage {
    project: String,
    /// Версия, которую вы видели последней.
    revision: u64,
    /// PNG или GIF в base64.
    data: Option<String>,
    /// Ключ из prepare_upload.
    upload: Option<String>,
    layer: u32,
    frame: u32,
    /// Куда попадёт левый верхний угол.
    x: i32,
    y: i32,
    /// В индексном рисунке заменять цвета ближайшими из палитры.
    #[serde(default)]
    nearest: bool,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct InspectTiles {
    project: String,
    tileset: u32,
    /// Во сколько раз увеличить; без него подбирается само.
    scale: Option<u32>,
    /// Цвет фона под прозрачным.
    #[schemars(with = "Option<Hex>")]
    background: Option<Backdrop>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ReadMap {
    project: String,
    /// Слой-карта.
    layer: u32,
    /// Номер кадра; без него первый.
    frame: Option<u32>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct ImportTiles {
    project: String,
    /// Версия, которую вы видели последней.
    revision: u64,
    /// PNG или GIF в base64.
    data: Option<String>,
    /// Ключ из prepare_upload.
    upload: Option<String>,
    tileset: u32,
    /// Рамка вокруг всех тайлов на картинке.
    #[serde(default)]
    margin: u32,
    /// Промежуток между тайлами.
    #[serde(default)]
    gap: u32,
    /// Взять и пустые, и повторные тайлы, чтобы порядок остался как на картинке.
    #[serde(default)]
    keep_all: bool,
    /// В индексном рисунке заменять цвета ближайшими из палитры.
    #[serde(default)]
    nearest: bool,
}

#[derive(Deserialize, JsonSchema)]
struct ExportFile {
    project: String,
    #[serde(flatten)]
    what: Export,
}

type Blocks = Result<Vec<ContentBlock>, Problem>;
type Answer = Result<CallToolResult, ErrorData>;

fn text(value: &Value) -> ContentBlock {
    ContentBlock::text(value.to_string())
}

fn png(bytes: &[u8]) -> ContentBlock {
    ContentBlock::image(BASE64_STANDARD.encode(bytes), "image/png")
}

fn number(project: &str) -> Result<ProjectId, Problem> {
    ProjectId::parse(project).ok_or_else(Problem::no_project)
}

/// Описание рисунка. Длинный список Cel заменяется их числом.
fn about(projects: &Projects, id: ProjectId) -> Result<Value, Problem> {
    let mut info = projects.info(id)?;
    let count = info["cels"].as_array().map_or(0, Vec::len);
    if count > MAX_CELS {
        info["cels"] = json!(format!("{count} клеток, слишком много для списка"));
    }
    Ok(info)
}

fn picture(doc: &Document, view: &View) -> Blocks {
    let shown = show(doc, view)?;
    let Rect { x, y, width, height } = shown.region;
    let note = json!({ "revision": doc.revision(), "region": [x, y, width, height], "scale": shown.scale });
    Ok(vec![text(&note), png(&shown.png)])
}

#[tool_router]
impl Studio {
    /// Выполняет работу в стороне от остальных запросов. Отказ ядра это ответ для Claude, а не ошибка протокола.
    async fn answer(&self, work: impl FnOnce(&Projects) -> Blocks + Send + 'static) -> Answer {
        Ok(match self.app.run(work).await {
            Ok(blocks) => CallToolResult::success(blocks),
            Err(problem) => CallToolResult::error(vec![text(&problem.to_json())]),
        })
    }

    /// Файл из base64 или присланный по ссылке.
    fn bytes(&self, data: Option<&str>, upload: Option<&str>) -> Result<Vec<u8>, Problem> {
        match (data, upload) {
            (Some(data), None) => BASE64_STANDARD.decode(data.trim()).map_err(|_| Problem::bad("bad_base64", "data это не base64")),
            (None, Some(key)) => Ok(self.links.file(key).ok_or_else(Problem::no_link)?.bytes.clone()),
            _ => Err(Problem::bad("bad_request", "Укажите что-нибудь одно: data или upload")),
        }
    }

    #[tool(description = "Рисунки на сервере, недавние первыми: номер, имя, размер, число кадров и слоёв, версия.", annotations(read_only_hint = true))]
    async fn list_projects(&self) -> Answer {
        self.answer(|projects| Ok(vec![text(&json!(projects.list()))])).await
    }

    #[tool(description = "Создаёт рисунок с одним слоем и одним кадром. Возвращает его описание с номерами и revision.", annotations(destructive_hint = false))]
    async fn create_project(&self, Parameters(ask): Parameters<Create>) -> Answer {
        self.answer(move |projects| {
            let mode = if ask.indexed { ColorMode::Indexed { transparent: 0 } } else { ColorMode::Rgba };
            let new = New { name: ask.name, width: ask.width, height: ask.height, mode, palette: ask.palette.into_iter().map(|hex| hex.0).collect(), layer: ask.layer.unwrap_or_else(|| "Слой 1".into()) };
            let id = projects.create(new)?.id;
            Ok(vec![text(&about(projects, id)?)])
        })
        .await
    }

    #[tool(description = "Описание рисунка: размер, палитра, слои снизу вверх, кадры, теги, занятые клетки (cels), revision, сколько шагов можно отменить.", annotations(read_only_hint = true))]
    async fn get_project(&self, Parameters(ask): Parameters<Target>) -> Answer {
        self.answer(move |projects| Ok(vec![text(&about(projects, number(&ask.project)?)?)])).await
    }

    #[tool(description = "Копия рисунка под новым именем: чтобы пробовать, не трогая исходный.", annotations(destructive_hint = false))]
    async fn duplicate_project(&self, Parameters(ask): Parameters<Duplicate>) -> Answer {
        self.answer(move |projects| Ok(vec![text(&json!(projects.duplicate(number(&ask.project)?, ask.name)?))])).await
    }

    #[tool(description = "Удаляет рисунок. 30 дней он лежит в корзине сервера, но вернуть его оттуда может только владелец.", annotations(destructive_hint = true))]
    async fn delete_project(&self, Parameters(ask): Parameters<Target>) -> Answer {
        self.answer(move |projects| projects.delete(number(&ask.project)?).map(|()| vec![text(&json!({ "ok": true }))])).await
    }

    #[tool(
        description = "Меняет рисунок списком команд: рисование, выделение, слои, кадры, теги, палитра, размер. Пакет выполняется целиком или никак: при ошибке ответ называет номер команды, а рисунок остаётся прежним. Одному undo соответствует один пакет. Возвращает новую revision, номера созданного (по порядку команд) и изменённые области. С полем view сразу показывает результат.",
        annotations(destructive_hint = false)
    )]
    async fn apply_batch(&self, Parameters(ask): Parameters<Apply>) -> Answer {
        self.answer(move |projects| {
            let id = number(&ask.project)?;
            let names: Vec<Value> = ask.commands.as_array().map(|list| list.iter().map(|command| command["as"].clone()).collect()).unwrap_or_default();
            let batch = Batch { revision: ask.revision, commands: ask.commands, dry_run: ask.dry_run, key: ask.key, by: NAME.into() };
            let mut done = json!(projects.apply(id, batch)?);
            for created in done["created"].as_array_mut().into_iter().flatten() {
                let name = created["command"].as_u64().and_then(|index| names.get(index as usize)).cloned();
                created["as"] = name.unwrap_or(Value::Null);
            }
            let mut blocks = vec![text(&done)];
            if let Some(view) = ask.view {
                // Пакет уже выполнен: из-за неудачного просмотра нельзя отвечать, будто его не было.
                blocks.extend(projects.view(id, |doc| picture(doc, &view)).unwrap_or_else(|problem| vec![text(&json!({ "view": problem.to_json()["error"] }))]));
            }
            Ok(blocks)
        })
        .await
    }

    #[tool(description = "Отменяет последние пакеты, в том числе сделанные человеком в редакторе.", annotations(destructive_hint = false))]
    async fn undo(&self, Parameters(ask): Parameters<Steps>) -> Answer {
        self.step(ask, |projects, id, revision| projects.undo(id, revision, None, NAME.into())).await
    }

    #[tool(description = "Возвращает отменённые пакеты.", annotations(destructive_hint = false))]
    async fn redo(&self, Parameters(ask): Parameters<Steps>) -> Answer {
        self.step(ask, |projects, id, revision| projects.redo(id, revision, None, NAME.into())).await
    }

    async fn step(&self, ask: Steps, step: impl Fn(&Projects, ProjectId, u64) -> Result<crate::projects::Changed, Problem> + Send + 'static) -> Answer {
        self.answer(move |projects| {
            let id = number(&ask.project)?;
            let mut done = step(projects, id, ask.revision)?;
            let mut count = 1;
            while count < ask.steps.unwrap_or(1).min(100) {
                match step(projects, id, done.outcome.revision) {
                    Ok(next) => done = next,
                    Err(problem) if problem.code.starts_with("nothing_to_") => break,
                    Err(problem) => return Err(problem),
                }
                count += 1;
            }
            Ok(vec![text(&json!({ "revision": done.outcome.revision, "steps": count, "undo": done.undo, "redo": done.redo }))])
        })
        .await
    }

    #[tool(description = "Показывает кадр картинкой. Увеличение подбирается само; scale: 1 это вид в игре, region с большим scale показывает подробности, ruler добавляет координаты, background меняет фон под прозрачным.", annotations(read_only_hint = true))]
    async fn preview(&self, Parameters(ask): Parameters<Preview>) -> Answer {
        self.answer(move |projects| projects.view(number(&ask.project)?, |doc| picture(doc, &ask.view))).await
    }

    #[tool(description = "Показывает кадры анимации рядом, в порядке проигрывания; над каждым его номер.", annotations(read_only_hint = true))]
    async fn preview_animation(&self, Parameters(ask): Parameters<PreviewAnimation>) -> Answer {
        self.answer(move |projects| {
            projects.view(number(&ask.project)?, |doc| {
                let sheet = contact_sheet(doc, ask.tag, ask.scale, ask.background)?;
                let frames: Vec<Value> = sheet.frames.iter().map(|(frame, ms)| json!({ "frame": frame, "duration_ms": ms })).collect();
                Ok(vec![text(&json!({ "revision": doc.revision(), "columns": sheet.columns, "scale": sheet.scale, "frames": frames })), png(&sheet.png)])
            })
        })
        .await
    }

    #[tool(description = "Точные пиксели области строками, один знак на пиксель, точка пусто, legend объясняет знаки. Те же строки можно исправить и вернуть командой draw_rows.", annotations(read_only_hint = true))]
    async fn read_pixels(&self, Parameters(ask): Parameters<ReadPixels>) -> Answer {
        self.answer(move |projects| {
            projects.view(number(&ask.project)?, |doc| {
                let [x, y, width, height] = ask.region;
                let side = |value: u32| i32::try_from(value).unwrap_or(i32::MAX);
                let region = doc.canvas().intersect(&Rect::new(side(x), side(y), width, height)).ok_or(yopix_core::Error::OutsideCanvas)?;
                if region.area() > MAX_READ {
                    return Err(yopix_core::Error::Limit { what: "пиксели за один раз", max: MAX_READ }.into());
                }
                let read = rows(doc, frame_of(doc, ask.frame), ask.layer.map(LayerId), region)?;
                Ok(vec![text(&json!({ "revision": doc.revision(), "x": read.x, "y": read.y, "legend": read.legend })), ContentBlock::text(read.rows.join("\n"))])
            })
        })
        .await
    }

    #[tool(description = "Считает то, чего не видно глазами: цвета и сколько ими закрашено, почти одинаковые цвета, одинокие пиксели с координатами, границы нарисованного, лишние цвета палитры.", annotations(read_only_hint = true))]
    async fn inspect(&self, Parameters(ask): Parameters<Inspect>) -> Answer {
        self.answer(move |projects| projects.view(number(&ask.project)?, |doc| Ok(vec![text(&json!(analyze(doc, frame_of(doc, ask.frame), ask.layer.map(LayerId))?))]))).await
    }

    #[tool(description = "Проверяет анимацию по кадрам: длительность, границы нарисованного, где низ фигуры (не прыгает ли опора) и сколько пикселей изменилось с прошлого кадра.", annotations(read_only_hint = true))]
    async fn inspect_animation(&self, Parameters(ask): Parameters<InspectAnimation>) -> Answer {
        self.answer(move |projects| projects.view(number(&ask.project)?, |doc| Ok(vec![text(&animation(doc, ask.tag)?)]))).await
    }

    #[tool(description = "Готовит ссылку для большого файла. Отправьте его: curl -T файл <url>. Потом передайте upload в import_file или place_image.", annotations(destructive_hint = false))]
    async fn prepare_upload(&self) -> Answer {
        let links = self.links.clone();
        self.answer(move |_| {
            let (upload, url) = links.expect()?;
            Ok(vec![text(&json!({ "upload": upload, "url": url, "minutes": 15 }))])
        })
        .await
    }

    #[tool(description = "Создаёт рисунок из файла .yopix, .aseprite, PNG или GIF. PNG можно разрезать на кадры. Чего YoPix из .aseprite не перенял, сказано в lost.", annotations(destructive_hint = false))]
    async fn import_file(&self, Parameters(ask): Parameters<ImportFile>) -> Answer {
        let bytes = self.bytes(ask.data.as_deref(), ask.upload.as_deref());
        self.answer(move |projects| {
            let made = projects.import(&bytes?, &ask.name, "Слой 1", ask.cut)?;
            let mut about = about(projects, made.listed.id)?;
            if !made.lost.is_empty() {
                about["lost"] = json!(made.lost.iter().map(ToString::to_string).collect::<Vec<_>>());
            }
            Ok(vec![text(&about)])
        })
        .await
    }

    #[tool(description = "Кладёт готовую картинку (PNG или первый кадр GIF) на слой рисунка.", annotations(destructive_hint = false))]
    async fn place_image(&self, Parameters(ask): Parameters<PlaceImage>) -> Answer {
        let bytes = self.bytes(ask.data.as_deref(), ask.upload.as_deref());
        self.answer(move |projects| {
            let command = json!({ "type": "draw_bitmap", "layer": ask.layer, "frame": ask.frame, "x": ask.x, "y": ask.y, "nearest": ask.nearest });
            with_image(projects, &ask.project, ask.revision, &bytes?, command)
        })
        .await
    }

    #[tool(description = "Режет картинку (PNG или GIF) на тайлы и добавляет их в набор. Пустые и повторные пропускает.", annotations(destructive_hint = false))]
    async fn import_tiles(&self, Parameters(ask): Parameters<ImportTiles>) -> Answer {
        let bytes = self.bytes(ask.data.as_deref(), ask.upload.as_deref());
        self.answer(move |projects| {
            let command = json!({ "type": "cut_tiles", "tileset": ask.tileset, "margin": ask.margin, "gap": ask.gap, "unique": !ask.keep_all, "nearest": ask.nearest });
            with_image(projects, &ask.project, ask.revision, &bytes?, command)
        })
        .await
    }

    #[tool(description = "Показывает тайлы набора с их номерами и проверяет: какие повторяются (в том числе повёрнутыми; их уберёт merge_tiles) и у каких при повторении виден шов. seams: across слева направо и down сверху вниз, [перепад цвета через край, обычный перепад внутри].", annotations(read_only_hint = true))]
    async fn inspect_tiles(&self, Parameters(ask): Parameters<InspectTiles>) -> Answer {
        self.answer(move |projects| {
            projects.view(number(&ask.project)?, |doc| {
                let set = doc.tileset(TilesetId(ask.tileset))?;
                let board = show_tiles(doc, set, ask.scale, ask.background)?;
                let same: Vec<Value> = repeats(doc, set, true).into_iter().map(|(tile, like)| json!({ "tile": tile, "like": like })).collect();
                let visible: Vec<_> = seams(doc, set)?.into_iter().filter(|seam| seam.visible).collect();
                Ok(vec![text(&json!({ "revision": doc.revision(), "columns": board.columns, "scale": board.scale, "tiles": set.tiles.len(), "repeats": same, "seams": visible })), png(&board.png)])
            })
        })
        .await
    }

    #[tool(description = "Клетки слоя-карты строками: номера тайлов, как в команде place_tiles. column и row это место первой клетки.", annotations(read_only_hint = true))]
    async fn read_map(&self, Parameters(ask): Parameters<ReadMap>) -> Answer {
        self.answer(move |projects| {
            projects.view(number(&ask.project)?, |doc| {
                let map = doc.map(LayerId(ask.layer), frame_of(doc, ask.frame))?;
                Ok(vec![text(&json!({ "revision": doc.revision(), "column": map.column, "row": map.row, "rows": map.rows }))])
            })
        })
        .await
    }

    #[tool(description = "Выгружает файл: yopix (проект целиком), aseprite, png (кадр), gif, sequence (PNG каждого кадра в ZIP), sheet (лист кадров PNG и JSON), tileset (тайлы PNG и описание для Tiled), tilemap (карта для Tiled с картинками тайлов). Даёт ссылки на 15 минут: скачайте через curl -o. PNG сразу и показывает, если он небольшой.", annotations(read_only_hint = true))]
    async fn export(&self, Parameters(ask): Parameters<ExportFile>) -> Answer {
        let links = self.links.clone();
        self.answer(move |projects| {
            let files = projects.export(number(&ask.project)?, &ask.what)?;
            let shown: Vec<ContentBlock> = files.iter().filter(|file| file.mime == "image/png" && file.bytes.len() < 256 << 10).map(|file| png(&file.bytes)).collect();
            let offer = |file: Exported| {
                let (name, size) = (file.name.clone(), file.bytes.len());
                Ok(json!({ "name": name, "bytes": size, "url": links.offer(file)? }))
            };
            let files = files.into_iter().map(offer).collect::<Result<Vec<Value>, Problem>>()?;
            Ok([vec![text(&json!({ "files": files, "minutes": 15 }))], shown].concat())
        })
        .await
    }
}

/// Отправляет команду, дополнив её размером и пикселями картинки из файла.
fn with_image(projects: &Projects, project: &str, revision: u64, bytes: &[u8], mut command: Value) -> Blocks {
    let image = yopix_files::open(bytes, "", "Слой", None, projects.limits())?.doc;
    let Rect { width, height, .. } = image.canvas();
    let pixels = yopix_core::compose_final(&image, image.frames()[0].id, image.canvas())?;
    (command["width"], command["height"], command["format"], command["data"]) = (json!(width), json!(height), json!("rgba"), json!(BASE64_STANDARD.encode(pixels)));
    let batch = Batch { revision, commands: json!([command]), dry_run: false, key: None, by: NAME.into() };
    Ok(vec![text(&json!(projects.apply(number(project)?, batch)?))])
}

fn frame_of(doc: &Document, frame: Option<u32>) -> FrameId {
    frame.map_or(doc.frames()[0].id, FrameId)
}

/// Кадры по порядку проигрывания: где фигура и насколько кадр отличается от прошлого.
fn animation(doc: &Document, tag: Option<u32>) -> Result<Value, Problem> {
    let order = doc.play_order(tag.map(TagId))?;
    let mut frames = Vec::new();
    let mut before: Option<Vec<u8>> = None;
    for &frame in &order {
        let pixels = yopix_core::compose_final(doc, frame, doc.canvas())?;
        let changed = before.as_ref().map(|old| old.as_chunks::<4>().0.iter().zip(pixels.as_chunks::<4>().0).filter(|(a, b)| a != b).count());
        let drawn = drawn(doc, &pixels);
        frames.push(json!({ "frame": frame, "duration_ms": duration(doc, frame), "drawn": drawn, "bottom": drawn.map(|rect| rect.bottom() - 1), "changed_pixels": changed }));
        before = Some(pixels);
    }
    let total: u32 = order.iter().map(|&frame| duration(doc, frame)).sum();
    Ok(json!({ "revision": doc.revision(), "duration_ms": total, "frames": frames }))
}

fn drawn(doc: &Document, pixels: &[u8]) -> Option<Rect> {
    let width = doc.canvas().width as usize;
    let places = pixels.as_chunks::<4>().0.iter().enumerate().filter(|(_, pixel)| pixel[3] > 0);
    places.map(|(index, _)| Rect::new((index % width) as i32, (index / width) as i32, 1, 1)).reduce(|a, b| a.union(&b))
}

fn text_resource(uri: &str, mime: &str, text: String) -> ReadResourceResponse {
    ReadResourceResult::new(vec![ResourceContents::text(text, uri).with_mime_type(mime)]).into()
}

#[tool_handler(router = self.tool_router)]
impl ServerHandler for Studio {
    fn get_info(&self) -> ServerConfig {
        let abilities = ServerCapabilities::builder().enable_tools().enable_prompts().enable_resources().build();
        let mut info = ServerConfig::new(abilities);
        info.server_info.name = "yopix".into();
        info.server_info.title = Some("YoPix".into());
        info.server_info.version = env!("CARGO_PKG_VERSION").into();
        info.instructions = Some(GUIDE.into());
        info
    }

    async fn list_prompts(&self, _: Option<PaginatedRequestParams>, _: RequestContext<RoleServer>) -> Result<ListPromptsResult, ErrorData> {
        let prompts = prompts::TEMPLATES.iter().map(|template| {
            let fields = template.fields.iter().map(|(name, about, required)| PromptArgument::new(*name).with_description(*about).with_required(*required)).collect();
            Prompt::new(template.name, Some(template.about), Some(fields)).with_title(template.title)
        });
        Ok(ListPromptsResult::with_all_items(prompts.collect()))
    }

    async fn get_prompt(&self, ask: GetPromptRequestParams, _: RequestContext<RoleServer>) -> Result<GetPromptResponse, ErrorData> {
        let template = prompts::TEMPLATES.iter().find(|template| template.name == ask.name).ok_or_else(|| ErrorData::invalid_params("Нет такой заготовки", None))?;
        let given = ask.arguments.unwrap_or_default();
        let filled = prompts::fill(template, |name| given.get(name).and_then(Value::as_str).map(String::from));
        Ok(GetPromptResult::new(vec![PromptMessage::new_text(Role::User, filled)]).with_description(template.about).into())
    }

    async fn list_resources(&self, _: Option<PaginatedRequestParams>, _: RequestContext<RoleServer>) -> Result<ListResourcesResult, ErrorData> {
        let docs = [("yopix://docs/drawing", "Как рисовать"), ("yopix://docs/commands", "Команды apply_batch")].map(|(uri, name)| Resource::new(uri, name).with_mime_type("text/markdown"));
        Ok(ListResourcesResult::with_all_items(docs.to_vec()))
    }

    async fn list_resource_templates(&self, _: Option<PaginatedRequestParams>, _: RequestContext<RoleServer>) -> Result<ListResourceTemplatesResult, ErrorData> {
        let project = ResourceTemplate::new("yopix://projects/{project}/info", "Описание рисунка").with_mime_type("application/json");
        Ok(ListResourceTemplatesResult::with_all_items(vec![project]))
    }

    async fn read_resource(&self, ask: ReadResourceRequestParams, _: RequestContext<RoleServer>) -> Result<ReadResourceResponse, ErrorData> {
        match ask.uri.as_str() {
            "yopix://docs/drawing" => return Ok(text_resource(&ask.uri, "text/markdown", GUIDE.into())),
            "yopix://docs/commands" => return Ok(text_resource(&ask.uri, "text/markdown", COMMANDS.into())),
            _ => {}
        }
        let missing = || ErrorData::resource_not_found("Нет такого ресурса", None);
        let id = ask.uri.strip_prefix("yopix://projects/").and_then(|rest| rest.strip_suffix("/info")).and_then(ProjectId::parse).ok_or_else(missing)?;
        let info = self.app.run(move |projects| about(projects, id)).await.map_err(|_| missing())?;
        Ok(text_resource(&ask.uri, "application/json", info.to_string()))
    }
}
