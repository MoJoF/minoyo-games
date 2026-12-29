//! Ядро YoPix для браузера.
//!
//! Обычные функции с числами, без wasm-bindgen: обёртка на стороне браузера это `yopix/js/core.js`.
//! Данные ходят так: браузер просит память через `yp_alloc`, кладёт туда байты и передаёт адрес с длиной.
//! Ответ остаётся в памяти модуля до следующего вызова: `yp_answer` и `yp_answer_len` говорят, где он.
//!
//! Функции возвращают 0, если всё хорошо, и 1, если нет: тогда в ответе `{"code", "message", "command"}`.

use std::cell::RefCell;

use serde::Deserialize;
use serde_json::{json, Value};
use yopix_core::{compose, info, repeats, seams, ColorMode, Command, Document, Editor, Failure, FrameId, Hex, Kind, LayerId, Limits, Outcome, Rect, TilesetId};
use yopix_files::{export, open as open_file, yopix, Cut, Export, FileError, Opened};

#[derive(Default)]
struct State {
    /// Открытые документы. Номер документа это место в списке.
    editors: Vec<Option<Editor>>,
    answer: Vec<u8>,
}

thread_local! {
    static STATE: RefCell<State> = RefCell::default();
}

/// Почему вызов не удался.
struct Trouble(Value);

impl<E: Into<Failure>> From<E> for Trouble {
    fn from(error: E) -> Self {
        let failure = error.into();
        Trouble(json!({ "code": failure.error.code(), "message": failure.error.to_string(), "command": failure.command }))
    }
}

/// Ошибка файла: своя, а не из пакета команд.
fn refused(error: FileError) -> Trouble {
    Trouble(json!({ "code": error.code(), "message": error.to_string(), "command": null }))
}

type Reply = Result<Vec<u8>, Trouble>;

/// Сам вызов составлен неправильно: это ошибка в коде редактора, а не в рисунке.
fn misuse(message: impl ToString) -> Trouble {
    Trouble(json!({ "code": "bad_request", "message": message.to_string(), "command": null }))
}

fn to_json(value: &impl serde::Serialize) -> Reply {
    serde_json::to_vec(value).map_err(misuse)
}

fn from_json<'a, T: Deserialize<'a>>(bytes: &'a [u8]) -> Result<T, Trouble> {
    serde_json::from_slice(bytes).map_err(misuse)
}

fn respond(work: impl FnOnce(&mut Vec<Option<Editor>>) -> Reply) -> i32 {
    STATE.with_borrow_mut(|state| {
        let (code, answer) = match work(&mut state.editors) {
            Ok(answer) => (0, answer),
            Err(Trouble(problem)) => (1, problem.to_string().into_bytes()),
        };
        state.answer = answer;
        code
    })
}

fn with_editor(id: u32, work: impl FnOnce(&mut Editor) -> Reply) -> i32 {
    respond(|editors| match editors.get_mut(id as usize) {
        Some(Some(editor)) => work(editor),
        _ => Err(misuse("нет такого документа")),
    })
}

/// Память для байт от браузера.
#[no_mangle]
pub extern "C" fn yp_alloc(length: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; length].into_boxed_slice()).cast()
}

/// Забирает байты, положенные браузером; память освобождается сама.
///
/// # Safety
/// `address` получен от `yp_alloc` с той же длиной и больше не используется.
unsafe fn take(address: *mut u8, length: usize) -> Box<[u8]> {
    Box::from_raw(std::ptr::slice_from_raw_parts_mut(address, length))
}

#[no_mangle]
pub extern "C" fn yp_answer() -> *const u8 {
    STATE.with_borrow(|state| state.answer.as_ptr())
}

#[no_mangle]
pub extern "C" fn yp_answer_len() -> usize {
    STATE.with_borrow(|state| state.answer.len())
}

#[derive(Deserialize)]
struct New {
    name: String,
    width: u32,
    height: u32,
    mode: ColorMode,
    palette: Vec<Hex>,
    /// Имя первого слоя. В историю отмены он не попадает.
    layer: String,
}

/// Держит документ открытым и даёт ему номер.
fn open(editors: &mut Vec<Option<Editor>>, doc: Document) -> usize {
    let editor = Some(Editor::new(doc, Limits::default()));
    match editors.iter().position(Option::is_none) {
        Some(free) => {
            editors[free] = editor;
            free
        }
        None => {
            editors.push(editor);
            editors.len() - 1
        }
    }
}

/// Новый документ: `{"name", "width", "height", "mode", "palette", "layer"}`. Ответ: номер документа.
///
/// # Safety
/// Байты положены в память от `yp_alloc(length)`.
#[no_mangle]
pub unsafe extern "C" fn yp_create(address: *mut u8, length: usize) -> i32 {
    let bytes = take(address, length);
    respond(|editors| {
        let new: New = from_json(&bytes)?;
        let palette = new.palette.iter().map(|hex| hex.0).collect();
        let doc = Document::new(&new.name, new.width, new.height, new.mode, palette, &Limits::default())?;
        let mut editor = Editor::new(doc, Limits::default());
        editor.apply(0, &[Command::CreateLayer { name: new.layer, index: None, parent: None, kind: Kind::Paint, tileset: None, alias: None }])?;
        to_json(&open(editors, editor.into_document()))
    })
}

/// Открывает `.yopix`, `.aseprite`, PNG или GIF. Впереди байт файла четыре байта длины и JSON `{"name", "layer", "cut"}`.
/// Ответ: `{"id", "lost"}`, номер документа и то, чего YoPix из файла не перенял.
///
/// # Safety
/// Байты положены в память от `yp_alloc(length)`.
#[no_mangle]
pub unsafe extern "C" fn yp_open(address: *mut u8, length: usize) -> i32 {
    #[derive(Deserialize)]
    struct Ask {
        name: String,
        layer: String,
        cut: Option<Cut>,
    }
    let bytes = take(address, length);
    respond(|editors| {
        let (size, rest) = bytes.split_first_chunk::<4>().ok_or_else(|| misuse("нет заголовка"))?;
        let (header, file) = rest.split_at_checked(u32::from_le_bytes(*size) as usize).ok_or_else(|| misuse("заголовок длиннее файла"))?;
        let ask: Ask = from_json(header)?;
        let Opened { doc, lost } = open_file(file, &ask.name, &ask.layer, ask.cut, &Limits::default()).map_err(refused)?;
        to_json(&json!({ "id": open(editors, doc), "lost": lost }))
    })
}

/// Документ в формате `.yopix`.
#[no_mangle]
pub extern "C" fn yp_save(id: u32) -> i32 {
    with_editor(id, |editor| yopix::save(editor.document()).map_err(refused))
}

/// Готовит файл: в аргументе [`Export`]. Ответ: четыре байта длины, JSON `{"name", "mime"}` и сам файл. Несколько файлов приходят одним ZIP.
///
/// # Safety
/// Байты положены в память от `yp_alloc(length)`.
#[no_mangle]
pub unsafe extern "C" fn yp_export(id: u32, address: *mut u8, length: usize) -> i32 {
    let bytes = take(address, length);
    with_editor(id, |editor| {
        let what: Export = from_json(&bytes)?;
        let file = export(editor.document(), &what).and_then(yopix_files::export::bundle).map_err(refused)?;
        let header = to_json(&json!({ "name": file.name, "mime": file.mime }))?;
        Ok([&(header.len() as u32).to_le_bytes()[..], &header, &file.bytes].concat())
    })
}

#[no_mangle]
pub extern "C" fn yp_close(id: u32) {
    STATE.with_borrow_mut(|state| {
        if let Some(slot) = state.editors.get_mut(id as usize) {
            *slot = None;
        }
    });
}

/// Описание документа без пикселей и сколько шагов можно отменить и повторить.
#[no_mangle]
pub extern "C" fn yp_info(id: u32) -> i32 {
    with_editor(id, |editor| {
        let mut answer = serde_json::to_value(info(editor.document())).map_err(misuse)?;
        (answer["undo"], answer["redo"]) = (json!(editor.steps().0), json!(editor.steps().1));
        to_json(&answer)
    })
}

/// Выполняет пакет команд. Ответ: что изменилось.
///
/// # Safety
/// Байты положены в память от `yp_alloc(length)`.
#[no_mangle]
pub unsafe extern "C" fn yp_apply(id: u32, address: *mut u8, length: usize) -> i32 {
    let bytes = take(address, length);
    with_editor(id, |editor| {
        let commands: Vec<Command> = from_json(&bytes)?;
        to_json(&editor.apply(editor.document().revision(), &commands)?)
    })
}

fn step(id: u32, work: impl FnOnce(&mut Editor, u64) -> Result<Outcome, yopix_core::Error>) -> i32 {
    with_editor(id, |editor| {
        let revision = editor.document().revision();
        to_json(&work(editor, revision)?)
    })
}

#[no_mangle]
pub extern "C" fn yp_undo(id: u32) -> i32 {
    step(id, Editor::undo)
}

#[no_mangle]
pub extern "C" fn yp_redo(id: u32) -> i32 {
    step(id, Editor::redo)
}

/// Собирает часть кадра. Ответ: пиксели RGBA.
#[no_mangle]
pub extern "C" fn yp_compose(id: u32, frame: u32, x: i32, y: i32, width: u32, height: u32) -> i32 {
    with_editor(id, |editor| Ok(compose(editor.document(), FrameId(frame), Rect::new(x, y, width, height))?))
}

/// Что окажется выделено после пакета: отрезки `[x, y, длина]` или null, если выделения нет. Документ не меняется.
///
/// # Safety
/// Байты положены в память от `yp_alloc(length)`.
#[no_mangle]
pub unsafe extern "C" fn yp_selection(id: u32, address: *mut u8, length: usize) -> i32 {
    let bytes = take(address, length);
    with_editor(id, |editor| {
        let commands: Vec<Command> = from_json(&bytes)?;
        to_json(&editor.selection(&commands)?)
    })
}

/// Прямоугольник и его пиксели одним куском: четыре числа i32 (x, y, ширина, высота), потом RGBA. Пусто, если картинки нет.
fn picture(found: Option<(Rect, Vec<u8>)>) -> Reply {
    let Some((rect, mut pixels)) = found else { return Ok(Vec::new()) };
    let mut answer: Vec<u8> = [rect.x, rect.y, rect.width as i32, rect.height as i32].iter().flat_map(|n| n.to_le_bytes()).collect();
    answer.append(&mut pixels);
    Ok(answer)
}

/// Копирует выделенное командами: `{"commands", "layer"}`. Без слоя берёт картинку из всех слоёв. Ответ как у [`yp_preview`].
///
/// # Safety
/// Байты положены в память от `yp_alloc(length)`.
#[no_mangle]
pub unsafe extern "C" fn yp_copy(id: u32, frame: u32, address: *mut u8, length: usize) -> i32 {
    #[derive(Deserialize)]
    struct Ask {
        commands: Vec<Command>,
        layer: Option<u32>,
    }
    let bytes = take(address, length);
    with_editor(id, |editor| {
        let ask: Ask = from_json(&bytes)?;
        picture(editor.copy(&ask.commands, FrameId(frame), ask.layer.map(LayerId))?)
    })
}

/// Показывает кадр после пакета, ничего не меняя: `{"commands", "region"}`.
/// Ответ: четыре числа i32 (x, y, ширина, высота) и пиксели RGBA; пусто, если картинка не изменилась.
///
/// # Safety
/// Байты положены в память от `yp_alloc(length)`.
#[no_mangle]
pub unsafe extern "C" fn yp_preview(id: u32, frame: u32, address: *mut u8, length: usize) -> i32 {
    #[derive(Deserialize)]
    struct Ask {
        commands: Vec<Command>,
        region: Option<Rect>,
    }
    let bytes = take(address, length);
    with_editor(id, |editor| {
        let ask: Ask = from_json(&bytes)?;
        picture(editor.preview(&ask.commands, FrameId(frame), ask.region)?)
    })
}

/// Все тайлы набора столбиком, по порядку показа. Ответ как у `yp_preview`: четыре числа и пиксели RGBA; пусто, если тайлов нет.
#[no_mangle]
pub extern "C" fn yp_tiles(id: u32, tileset: u32) -> i32 {
    with_editor(id, |editor| {
        let doc = editor.document();
        let set = doc.tileset(TilesetId(tileset))?;
        let pixels = set.tiles.iter().map(|tile| doc.tile_picture(set, tile.id)).collect::<Result<Vec<_>, _>>()?.concat();
        let area = Rect::new(0, 0, set.width, set.height * set.tiles.len() as u32);
        picture((!pixels.is_empty()).then_some((area, pixels)))
    })
}

/// Клетки слоя-карты: `{"x", "y", "column", "row", "rows"}`.
#[no_mangle]
pub extern "C" fn yp_map(id: u32, layer: u32, frame: u32) -> i32 {
    with_editor(id, |editor| to_json(&editor.document().map(LayerId(layer), FrameId(frame))?))
}

/// Повторы и швы набора: `{"repeats": [[тайл, клетка-замена]], "seams": [...]}`.
#[no_mangle]
pub extern "C" fn yp_check_tiles(id: u32, tileset: u32) -> i32 {
    with_editor(id, |editor| {
        let doc = editor.document();
        let set = doc.tileset(TilesetId(tileset))?;
        to_json(&json!({ "repeats": repeats(doc, set, true), "seams": seams(doc, set)? }))
    })
}
