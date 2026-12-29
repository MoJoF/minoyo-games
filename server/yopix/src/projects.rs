//! Рисунки сервера: одни и те же действия для HTTP и для MCP.
//!
//! Все функции здесь обычные, не async: они считают пиксели и пишут на диск, поэтому вызывать их надо в `spawn_blocking`.

use std::collections::{BTreeMap, VecDeque};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::SystemTime;

use axum::http::StatusCode;
use serde::Serialize;
use serde_json::{json, Value};
use tokio::sync::broadcast;
use yopix_core::{Area, ColorMode, Command, Document, Editor, info, Kind, Limits, Outcome, Rgba};
use yopix_files::yopix::{self, Summary};
use yopix_files::aseprite::Lost;
use yopix_files::{export, Cut, Export, Exported, Opened};

use crate::store::{millis, Store};
pub use crate::store::ProjectId;
use crate::Problem;

/// Сколько последних пакетов помним, чтобы не выполнить один и тот же дважды.
const KEPT_KEYS: usize = 64;
/// Команды длиннее этого в событие не кладём: клиенту проще скачать рисунок.
const MAX_EVENT: usize = 256 << 10;

/// Что делают с документом. Уходит всем открытым редакторам: одинаковое ядро выполнит то же самое и получит то же самое.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Step {
    Commands(Arc<Value>),
    Undo,
    Redo,
    /// Слишком большое изменение: скачайте рисунок заново.
    Reload,
}

/// Что случилось на сервере.
#[derive(Clone, Debug, Serialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum Event {
    Created { project: ProjectId },
    /// `areas` и `structure` говорят, что затронуто: их достаточно, чтобы понять, столкнулись ли правки.
    Changed { project: ProjectId, revision: u64, by: String, step: Step, structure: bool, areas: Vec<Area>, undo: usize, redo: usize },
    Deleted { project: ProjectId },
}

/// Рисунок в списке.
#[derive(Clone, Debug, Serialize)]
pub struct Listed {
    pub id: ProjectId,
    #[serde(flatten)]
    pub summary: Summary,
    /// Когда меняли, в миллисекундах с 1970 года.
    pub updated_at: u64,
}

/// Итог изменения.
#[derive(Clone, Debug, Serialize)]
pub struct Changed {
    #[serde(flatten)]
    pub outcome: Outcome,
    pub undo: usize,
    pub redo: usize,
}

/// Рисунок из файла и то, чего YoPix из него не перенял.
#[derive(Debug, Serialize)]
pub struct Imported {
    #[serde(flatten)]
    pub listed: Listed,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub lost: Vec<Lost>,
}

/// Новый рисунок.
#[derive(Clone, Debug)]
pub struct New {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub mode: ColorMode,
    pub palette: Vec<Rgba>,
    pub layer: String,
}

/// Пакет команд от клиента.
pub struct Batch {
    pub revision: u64,
    /// Команды как пришли, в JSON.
    pub commands: Value,
    pub dry_run: bool,
    /// Повтор с тем же ключом вернёт прежний ответ, а не нарисует второй раз.
    pub key: Option<String>,
    /// Кто меняет: клиент узнаёт по этому имени собственные изменения.
    pub by: String,
}

struct Open {
    editor: Editor,
    done: VecDeque<(String, Changed)>,
}

/// Место в памяти для открытого рисунка. Пусто, если его надо прочитать с диска.
type Slot = Arc<Mutex<Option<Open>>>;

#[derive(Default)]
struct State {
    listed: BTreeMap<ProjectId, Listed>,
    /// Последние открытые, недавние в конце.
    open: Vec<(ProjectId, Slot)>,
}

pub struct Projects {
    store: Store,
    limits: Limits,
    max_projects: usize,
    max_open: usize,
    state: Mutex<State>,
    events: broadcast::Sender<Event>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl Projects {
    pub fn open(config: &crate::config::Config) -> std::io::Result<Self> {
        let store = Store::open(&config.data_dir)?;
        let mut state = State::default();
        for (id, updated_at) in store.list()? {
            match yopix::peek(&store.read(id)?) {
                Ok(summary) => drop(state.listed.insert(id, Listed { id, summary, updated_at })),
                // Остальные рисунки из-за одного испорченного файла пропасть не должны.
                Err(error) => match load(&store, id, &config.limits) {
                    Ok(doc) => drop(state.listed.insert(id, Listed { id, summary: yopix::summary(&doc), updated_at })),
                    Err(_) => tracing::error!("рисунок {id} не читается: {error}"),
                },
            }
        }
        let (events, _) = broadcast::channel(256);
        Ok(Projects { store, limits: config.limits.clone(), max_projects: config.max_projects, max_open: config.max_open, state: Mutex::new(state), events })
    }

    /// Подписка на изменения всех рисунков.
    pub fn subscribe(&self) -> broadcast::Receiver<Event> {
        self.events.subscribe()
    }

    pub fn limits(&self) -> &Limits {
        &self.limits
    }

    fn tell(&self, event: Event) {
        // Ошибка здесь значит только, что никто не слушает.
        let _ = self.events.send(event);
    }

    /// Все рисунки, недавние первыми.
    pub fn list(&self) -> Vec<Listed> {
        let mut found: Vec<Listed> = lock(&self.state).listed.values().cloned().collect();
        found.sort_by_key(|one| (std::cmp::Reverse(one.updated_at), one.id));
        found
    }

    /// Кладёт документ на сервер новым рисунком.
    fn add(&self, doc: Document) -> Result<Listed, Problem> {
        if lock(&self.state).listed.len() >= self.max_projects {
            return Err(Problem::new(StatusCode::INSUFFICIENT_STORAGE, "too_many_projects", format!("На сервере уже {} рисунков. Удалите лишние", self.max_projects)));
        }
        let id = ProjectId::random().map_err(Problem::storage)?;
        self.store.write(id, &yopix::save(&doc)?).map_err(Problem::storage)?;
        let listed = Listed { id, summary: yopix::summary(&doc), updated_at: millis(SystemTime::now()) };
        lock(&self.state).listed.insert(id, listed.clone());
        self.tell(Event::Created { project: id });
        Ok(listed)
    }

    /// Новый рисунок с одним слоем.
    pub fn create(&self, new: New) -> Result<Listed, Problem> {
        let doc = Document::new(&new.name, new.width, new.height, new.mode, new.palette, &self.limits)?;
        let mut editor = Editor::new(doc, self.limits.clone());
        editor.apply(0, &[Command::CreateLayer { name: new.layer, index: None, parent: None, kind: Kind::Paint, tileset: None, alias: None }])?;
        self.add(editor.into_document())
    }

    /// Рисунок из файла `.yopix`, `.aseprite`, PNG или GIF.
    pub fn import(&self, bytes: &[u8], name: &str, layer: &str, cut: Option<Cut>) -> Result<Imported, Problem> {
        let Opened { doc, lost } = yopix_files::open(bytes, name, layer, cut, &self.limits)?;
        Ok(Imported { listed: self.add(doc)?, lost })
    }

    pub fn delete(&self, id: ProjectId) -> Result<(), Problem> {
        let slot = self.slot(id)?;
        let mut place = lock(&slot);   // ждём, пока закончится начатое изменение
        self.store.delete(id).map_err(Problem::storage)?;
        *place = None;
        let mut state = lock(&self.state);
        state.listed.remove(&id);
        state.open.retain(|(other, _)| *other != id);
        drop(state);
        self.tell(Event::Deleted { project: id });
        Ok(())
    }

    /// Место рисунка в памяти. Заодно забывает самые давние, если открыто слишком много.
    fn slot(&self, id: ProjectId) -> Result<Slot, Problem> {
        let mut state = lock(&self.state);
        if !state.listed.contains_key(&id) {
            return Err(Problem::no_project());
        }
        let slot = match state.open.iter().position(|(other, _)| *other == id) {
            Some(at) => state.open.remove(at).1,
            None => Slot::default(),
        };
        state.open.push((id, slot.clone()));
        let mut extra = state.open.len().saturating_sub(self.max_open);
        // Занятое сейчас не трогаем: счётчик ссылок больше единицы.
        state.open.retain(|(_, slot)| {
            let forget = extra > 0 && Arc::strong_count(slot) == 1;
            extra -= usize::from(forget);
            !forget
        });
        Ok(slot)
    }

    /// Открывает рисунок, если он ещё не открыт, и отдаёт его место в памяти. Пока идёт работа, остальные запросы к нему ждут.
    fn hold<T>(&self, id: ProjectId, work: impl FnOnce(&mut Option<Open>) -> Result<T, Problem>) -> Result<T, Problem> {
        let slot = self.slot(id)?;
        let mut place = lock(&slot);
        if !lock(&self.state).listed.contains_key(&id) {
            return Err(Problem::no_project());   // удалили, пока мы ждали
        }
        if place.is_none() {
            let doc = load(&self.store, id, &self.limits)?;
            *place = Some(Open { editor: Editor::new(doc, self.limits.clone()), done: VecDeque::new() });
        }
        work(&mut place)
    }

    fn with<T>(&self, id: ProjectId, work: impl FnOnce(&mut Open) -> Result<T, Problem>) -> Result<T, Problem> {
        self.hold(id, |place| place.as_mut().map_or_else(|| Err(Problem::no_project()), work))
    }

    /// Меняет рисунок и сразу пишет его на диск. Если запись не удалась, изменения не было.
    fn change(&self, id: ProjectId, by: String, key: Option<String>, step: Step, work: impl FnOnce(&mut Editor) -> Result<Outcome, Problem>) -> Result<Changed, Problem> {
        self.hold(id, |place| {
            let Some(open) = place else { return Err(Problem::no_project()) };
            if let Some((_, changed)) = open.done.iter().find(|(other, _)| Some(other) == key.as_ref()) {
                return Ok(changed.clone());
            }
            let before = open.editor.document().revision();
            let outcome = work(&mut open.editor)?;
            let (undo, redo) = open.editor.steps();
            let changed = Changed { outcome, undo, redo };
            if let Some(key) = key {
                open.done.truncate(KEPT_KEYS - 1);
                open.done.push_front((key, changed.clone()));
            }
            let doc = open.editor.document();
            if doc.revision() == before {
                return Ok(changed);
            }
            let listed = Listed { id, summary: yopix::summary(doc), updated_at: millis(SystemTime::now()) };
            if let Err(error) = yopix::save(doc).map_err(Problem::from).and_then(|bytes| self.store.write(id, &bytes).map_err(Problem::storage)) {
                *place = None;   // в памяти осталось то, чего нет на диске: в следующий раз прочитаем диск
                return Err(error);
            }
            lock(&self.state).listed.insert(id, listed);
            let Outcome { revision, structure, areas, .. } = changed.outcome.clone();
            self.tell(Event::Changed { project: id, revision, by, step, structure, areas, undo, redo });
            Ok(changed)
        })
    }

    /// Выполняет пакет команд целиком или не выполняет совсем.
    pub fn apply(&self, id: ProjectId, batch: Batch) -> Result<Changed, Problem> {
        let commands = parse(&batch.commands)?;
        if batch.dry_run {
            return self.with(id, |open| {
                open.editor.dry_run(batch.revision, &commands)?;
                let (undo, redo) = open.editor.steps();
                Ok(Changed { outcome: Outcome { revision: batch.revision, created: Vec::new(), structure: false, areas: Vec::new() }, undo, redo })
            });
        }
        let step = if batch.commands.to_string().len() > MAX_EVENT { Step::Reload } else { Step::Commands(Arc::new(batch.commands)) };
        self.change(id, batch.by, batch.key, step, |editor| Ok(editor.apply(batch.revision, &commands)?))
    }

    /// Заменяет рисунок целиком файлом `.yopix`. Так редактор присылает то, чего одной командой не скажешь:
    /// отмену шага, сделанного ещё до переноса на сервер. История отмены на сервере начинается заново.
    pub fn replace(&self, id: ProjectId, revision: u64, key: Option<String>, by: String, bytes: &[u8]) -> Result<Changed, Problem> {
        let doc = yopix::load(bytes, &self.limits)?;
        self.change(id, by, key, Step::Reload, |editor| {
            let actual = editor.document().revision();
            if actual != revision {
                return Err(yopix_core::Error::Conflict { expected: revision, actual }.into());
            }
            *editor = Editor::new(doc.with_revision(revision + 1), self.limits.clone());
            Ok(Outcome { revision: revision + 1, created: Vec::new(), structure: true, areas: Vec::new() })
        })
    }

    /// Копия рисунка под новым именем.
    pub fn duplicate(&self, id: ProjectId, name: String) -> Result<Listed, Problem> {
        let doc = self.view(id, |doc| Ok(doc.clone()))?;
        let mut editor = Editor::new(doc, self.limits.clone());
        editor.apply(editor.document().revision(), &[Command::RenameSprite { name }])?;
        self.add(editor.into_document())
    }

    pub fn undo(&self, id: ProjectId, revision: u64, key: Option<String>, by: String) -> Result<Changed, Problem> {
        self.change(id, by, key, Step::Undo, |editor| Ok(editor.undo(revision)?))
    }

    pub fn redo(&self, id: ProjectId, revision: u64, key: Option<String>, by: String) -> Result<Changed, Problem> {
        self.change(id, by, key, Step::Redo, |editor| Ok(editor.redo(revision)?))
    }

    /// Описание без пикселей и сколько шагов можно отменить и повторить.
    pub fn info(&self, id: ProjectId) -> Result<Value, Problem> {
        self.with(id, |open| {
            let mut answer = json!(info(open.editor.document()));
            (answer["id"], answer["undo"], answer["redo"]) = (json!(id), json!(open.editor.steps().0), json!(open.editor.steps().1));
            Ok(answer)
        })
    }

    /// Готовые файлы: картинка, анимация, лист кадров или сам проект.
    pub fn export(&self, id: ProjectId, what: &Export) -> Result<Vec<Exported>, Problem> {
        self.with(id, |open| Ok(export(open.editor.document(), what)?))
    }

    /// Работа с документом без изменений.
    pub fn view<T>(&self, id: ProjectId, work: impl FnOnce(&Document) -> Result<T, Problem>) -> Result<T, Problem> {
        self.with(id, |open| work(open.editor.document()))
    }
}

/// Читает рисунок, а если файл испорчен, то самую новую из прежних версий, которая открывается.
fn load(store: &Store, id: ProjectId, limits: &Limits) -> Result<Document, Problem> {
    let error = match store.read(id).map_err(Problem::storage).and_then(|bytes| Ok(yopix::load(&bytes, limits)?)) {
        Ok(doc) => return Ok(doc),
        Err(error) => error,
    };
    for path in store.versions(id).map_err(Problem::storage)? {
        if let Ok(doc) = std::fs::read(&path).map_err(Problem::storage).and_then(|bytes| Ok(yopix::load(&bytes, limits)?)) {
            tracing::warn!("рисунок {id} испорчен ({}), взята прежняя версия {}", error.message, path.display());
            return Ok(doc);
        }
    }
    Err(error)
}

/// Разбирает команды по одной, чтобы назвать номер той, в которой ошибка.
pub fn parse(commands: &Value) -> Result<Vec<Command>, Problem> {
    let list = commands.as_array().ok_or_else(|| Problem::bad("bad_request", "commands: нужен список команд"))?;
    let one = |(index, value): (usize, &Value)| {
        serde_json::from_value(value.clone()).map_err(|error| Problem { command: Some(index), ..Problem::bad("bad_command", error.to_string()) })
    };
    list.iter().enumerate().map(one).collect()
}
