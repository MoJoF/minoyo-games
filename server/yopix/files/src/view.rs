//! Картинки, по которым рисунок проверяют глазами: увеличенные, на заметном фоне, с линейкой.

use serde::Deserialize;
use yopix_core::{compose, compose_final, compose_layer, over, Document, FrameId, Hex, LayerId, Rect, Rgba, TagId, Tileset};

use crate::export::duration;
use crate::picture::Picture;
use crate::raster::write_png;
use crate::FileError;

/// Наибольшая сторона готовой картинки: крупнее модель всё равно уменьшит.
const SIDE: u32 = 1024;
/// К этой стороне подбирается увеличение, если его не назвали.
const COMFORT: u32 = 768;
/// Больше клеток на листе уже не разглядеть.
const MAX_FRAMES: usize = 64;
/// Через сколько пикселей рисунка проводить линии и ставить числа.
const STEP: u32 = 8;
const MARGIN: u32 = 22;
const PAPER: Rgba = [238, 238, 238, 255];
const INK: Rgba = [40, 40, 40, 255];
const LINE: Rgba = [0, 120, 255, 90];
const CHECKER: [Rgba; 2] = [[196, 196, 196, 255], [172, 172, 172, 255]];

/// Что показать.
#[derive(Clone, Debug, Default, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default, deny_unknown_fields)]
pub struct View {
    /// Номер кадра; без него первый.
    pub frame: Option<u32>,
    /// Только один слой, даже скрытый; без него готовая картинка.
    pub layer: Option<u32>,
    /// Часть холста [x, y, ширина, высота]; без неё весь.
    pub region: Option<[u32; 4]>,
    /// Показать и слои-образцы, которых не будет в готовом файле.
    pub references: bool,
    /// Во сколько раз увеличить; без него подбирается само. 1 показывает, каким спрайт будет в игре.
    pub scale: Option<u32>,
    /// Линейка: линии через 8 пикселей и координаты по краям. Нужна, чтобы назвать точное место.
    pub ruler: bool,
    /// Цвет фона под прозрачным. Без него серая клетка мельче пикселя рисунка.
    #[cfg_attr(feature = "schema", schemars(with = "Option<Hex>"))]
    pub background: Option<Backdrop>,
}

/// Цвет фона.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(transparent)]
pub struct Backdrop(Hex);

/// Готовый PNG и что на нём.
pub struct Shown {
    pub png: Vec<u8>,
    pub region: Rect,
    pub scale: u32,
}

/// Знаки 3×5 для линейки: по пять строк из трёх бит.
const DIGITS: [[u8; 5]; 10] = [
    [7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1],
    [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 2, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7],
];
/// Точка в знаке занимает 2×2 пикселя.
const DOT: u32 = 2;

fn number_width(number: u32) -> u32 {
    number.to_string().len() as u32 * 4 * DOT - DOT
}

impl Picture {
    fn dab(&mut self, x: u32, y: u32, color: Rgba) {
        if x < self.width && y < self.height {
            let pixel = &mut self.bytes.as_chunks_mut::<4>().0[(y * self.width + x) as usize];
            *pixel = over(*pixel, color);
        }
    }

    fn block(&mut self, x: u32, y: u32, width: u32, height: u32, color: Rgba) {
        for row in y..y + height {
            for column in x..x + width {
                self.dab(column, row, color);
            }
        }
    }

    fn number(&mut self, number: u32, x: u32, y: u32) {
        for (place, digit) in number.to_string().bytes().enumerate() {
            for (row, bits) in DIGITS[usize::from(digit - b'0')].iter().enumerate() {
                for column in (0..3).filter(|column| bits >> (2 - column) & 1 == 1) {
                    self.block(x + (place as u32 * 4 + column) * DOT, y + row as u32 * DOT, DOT, DOT, INK);
                }
            }
        }
    }
}

/// Наибольшее удобное увеличение картинки.
fn comfortable(width: u32, height: u32) -> u32 {
    (COMFORT / width.max(height)).clamp(1, 24)
}

/// Кладёт под прозрачное фон.
fn on_background(mut picture: Picture, scale: u32, background: Option<Backdrop>) -> Picture {
    let (cell, width) = (if scale > 1 { scale.div_ceil(2) } else { 4 }, picture.width as usize);
    for (index, pixel) in picture.bytes.as_chunks_mut::<4>().0.iter_mut().enumerate().filter(|(_, pixel)| pixel[3] < 255) {
        let (x, y) = ((index % width) as u32, (index / width) as u32);
        let below = background.map_or(CHECKER[((x / cell + y / cell) % 2) as usize], |color| over(CHECKER[0], color.0 .0));
        *pixel = over(below, *pixel);
    }
    picture
}

fn piece(doc: &Document, frame: FrameId, layer: Option<LayerId>, references: bool, region: Rect) -> Result<Picture, FileError> {
    let bytes = match layer {
        Some(layer) => compose_layer(doc, layer, frame, region)?,
        None if references => compose(doc, frame, region)?,
        None => compose_final(doc, frame, region)?,
    };
    Ok(Picture { width: region.width, height: region.height, bytes })
}

fn fits(width: u32, height: u32) -> Result<(), FileError> {
    if width.max(height) > SIDE {
        return Err(yopix_core::Error::Limit { what: "сторона картинки: уменьшите scale или region", max: u64::from(SIDE) }.into());
    }
    Ok(())
}

/// Показывает кадр или его часть.
pub fn show(doc: &Document, view: &View) -> Result<Shown, FileError> {
    let region = match view.region {
        None => doc.canvas(),
        Some([x, y, width, height]) => {
            let side = |value: u32| i32::try_from(value).unwrap_or(i32::MAX);
            doc.canvas().intersect(&Rect::new(side(x), side(y), width, height)).ok_or(yopix_core::Error::OutsideCanvas)?
        }
    };
    let scale = view.scale.unwrap_or_else(|| comfortable(region.width, region.height));
    fits(region.width.saturating_mul(scale), region.height.saturating_mul(scale))?;
    let frame = view.frame.map_or(doc.frames()[0].id, FrameId);
    let mut picture = on_background(piece(doc, frame, view.layer.map(LayerId), view.references, region)?.scaled(scale.max(1))?, scale, view.background);
    if view.ruler {
        picture = with_ruler(&picture, region, scale)?;
    }
    Ok(Shown { png: write_png(&picture, &[])?, region, scale })
}

/// Добавляет поля с координатами холста и линии через каждые восемь пикселей.
fn with_ruler(picture: &Picture, region: Rect, scale: u32) -> Result<Picture, FileError> {
    let mut sheet = Picture::empty(picture.width + MARGIN, picture.height + MARGIN)?;
    sheet.block(0, 0, sheet.width, sheet.height, PAPER);
    sheet.paste(picture, Rect::new(0, 0, picture.width, picture.height), MARGIN, MARGIN);
    let marks = |start: u32, length: u32| (start.div_ceil(STEP) * STEP..start + length).step_by(STEP as usize).map(move |at| (at, (at - start) * scale + MARGIN));
    // Числа не должны налезать друг на друга: на мелком увеличении подписываем реже.
    let every = (1..).map(|times| times * STEP).find(|step| step * scale >= number_width(888) + 6).unwrap_or(STEP);
    for (at, place) in marks(region.x as u32, region.width) {
        sheet.block(place, MARGIN, 1, picture.height, LINE);
        if at % every == 0 {
            sheet.number(at, place, 6);
        }
    }
    for (at, place) in marks(region.y as u32, region.height) {
        sheet.block(MARGIN, place, picture.width, 1, LINE);
        if at % every == 0 {
            sheet.number(at, 1, place);
        }
    }
    Ok(sheet)
}

/// Тайлы набора рядом, над каждым его номер.
pub fn show_tiles(doc: &Document, set: &Tileset, scale: Option<u32>, background: Option<Backdrop>) -> Result<Board, FileError> {
    let tiles = set.tiles.iter().map(|tile| {
        let bytes = doc.tile_picture(set, tile.id)?;
        Ok((u32::from(tile.id), Picture { width: set.width, height: set.height, bytes }))
    });
    board(set.size(), tiles.collect::<Result<Vec<_>, FileError>>()?, scale, background)
}

/// Кадры анимации рядом на одной картинке, над каждым его номер.
pub struct Contact {
    pub png: Vec<u8>,
    /// Номер кадра и длительность в том порядке, в каком они стоят на картинке: слева направо, сверху вниз.
    pub frames: Vec<(FrameId, u32)>,
    pub columns: u32,
    pub scale: u32,
}

/// Раскладывает кадры по порядку проигрывания.
pub fn contact_sheet(doc: &Document, tag: Option<u32>, scale: Option<u32>, background: Option<Backdrop>) -> Result<Contact, FileError> {
    let frames = doc.play_order(tag.map(TagId))?;
    if frames.len() > MAX_FRAMES {
        return Err(yopix_core::Error::Limit { what: "кадры на одном листе: смотрите по тегам", max: MAX_FRAMES as u64 }.into());
    }
    let canvas = doc.canvas();
    let pictures = frames.iter().map(|&frame| Ok((frame.0, piece(doc, frame, None, false, canvas)?))).collect::<Result<Vec<_>, FileError>>()?;
    let Board { png, columns, scale } = board((canvas.width, canvas.height), pictures, scale, background)?;
    Ok(Contact { png, frames: frames.iter().map(|&frame| (frame, duration(doc, frame))).collect(), columns, scale })
}

/// Лист с подписанными номерами картинками одного размера.
pub struct Board {
    pub png: Vec<u8>,
    pub columns: u32,
    pub scale: u32,
}

fn board((cell_width, cell_height): (u32, u32), pictures: Vec<(u32, Picture)>, scale: Option<u32>, background: Option<Backdrop>) -> Result<Board, FileError> {
    const GAP: u32 = 6;
    const TITLE: u32 = 5 * DOT + 4;
    let count = pictures.len() as u32;
    if count == 0 {
        return Err(yopix_core::Error::EmptyTileset.into());
    }
    // Мелкой картинке нужно место хотя бы под её номер.
    let widest = pictures.iter().map(|(number, _)| number_width(*number)).max().unwrap_or(0);
    let side = |scale: u32| (cell_width * scale).max(widest);
    let sheet_size = |columns: u32, scale: u32| (columns * (side(scale) + GAP) + GAP, count.div_ceil(columns) * (cell_height * scale + TITLE + GAP) + GAP);
    // Лучше тот расклад, где картинки крупнее.
    let best = |columns: u32| (1..=16).rev().find(|&scale| { let (w, h) = sheet_size(columns, scale); w.max(h) <= SIDE });
    let (columns, fitting) = (1..=count).filter_map(|columns| best(columns).map(|scale| (columns, scale))).max_by_key(|&(columns, scale)| (scale, columns)).unwrap_or((count.isqrt().max(1), 1));
    let scale = scale.unwrap_or(fitting).max(1);
    let columns = if scale <= fitting { columns } else { count.isqrt().max(1) };
    let (width, height) = sheet_size(columns, scale);
    fits(width, height)?;
    let mut sheet = Picture::empty(width, height)?;
    sheet.block(0, 0, width, height, PAPER);
    for (index, (number, picture)) in pictures.into_iter().enumerate() {
        let (column, row) = (index as u32 % columns, index as u32 / columns);
        let (x, y) = (GAP + column * (side(scale) + GAP), GAP + row * (cell_height * scale + TITLE + GAP));
        let picture = on_background(picture.scaled(scale)?, scale, background);
        sheet.number(number, x, y);
        sheet.paste(&picture, Rect::new(0, 0, picture.width, picture.height), x, y + TITLE);
    }
    Ok(Board { png: write_png(&sheet, &[])?, columns, scale })
}
