//! Лист кадров: одна картинка и описание к ней.
//!
//! Описание в том же виде, в каком его пишут TexturePacker и Aseprite («JSON array»): его читают Phaser, PixiJS и другие движки.

use serde::{Deserialize, Serialize};
use yopix_core::{Direction, Document, Error, FrameId, Rect, Slice, TagId};

use crate::export::{duration, frames_of, shot};
use crate::pack::pack;
use crate::picture::{Picture, MAX_SIDE};
use crate::FileError;

/// Как разложить кадры.
#[derive(Clone, Debug, Default, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct SheetOptions {
    /// Кадров в строке; 0 значит поровну по ширине и высоте.
    pub columns: u32,
    /// Пустая рамка по краю листа.
    pub padding: u32,
    /// Промежуток между кадрами.
    pub spacing: u32,
    /// На сколько пикселей повторить край каждого кадра наружу: спасает от щелей между плитками при сглаживании.
    pub extrude: u32,
    /// Обрезать пустые края кадров. Клетки листа остаются одинаковыми, по самому большому кадру.
    pub trim: bool,
    /// grid ставит кадры ровными клетками. packed укладывает их плотно, обрезает и одинаковые кладёт один раз: где какой, говорит JSON.
    pub layout: Layout,
    /// Номер именованной области: её точка опоры попадёт в описание каждого кадра (`pivot`, доли от размера кадра).
    pub pivot: Option<u32>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Layout {
    #[default]
    Grid,
    Packed,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Description {
    frames: Vec<Described>,
    meta: Meta,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Described {
    filename: String,
    /// Где кадр на листе.
    frame: Place,
    rotated: bool,
    trimmed: bool,
    /// Где вырезанный кусок стоял на холсте.
    sprite_source_size: Place,
    source_size: Size,
    duration: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pivot: Option<Point<f64>>,
}

#[derive(Clone, Copy, Serialize)]
struct Point<T> {
    x: T,
    y: T,
}

#[derive(Serialize)]
struct Place {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
}

#[derive(Serialize)]
struct Size {
    w: u32,
    h: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Meta {
    app: &'static str,
    image: String,
    format: &'static str,
    size: Size,
    scale: String,
    frame_tags: Vec<TagInfo>,
    slices: Vec<SliceInfo>,
}

/// Именованная область. Она одна на все кадры, поэтому ключ один, с кадра 0.
#[derive(Serialize)]
struct SliceInfo {
    name: String,
    keys: [SliceKey; 1],
}

#[derive(Serialize)]
struct SliceKey {
    frame: usize,
    bounds: Place,
    /// Середина рамки, которая тянется, от угла области.
    #[serde(skip_serializing_if = "Option::is_none")]
    center: Option<Place>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pivot: Option<Point<i32>>,
}

/// Тег: номера первого и последнего кадра на листе.
#[derive(Serialize)]
struct TagInfo {
    name: String,
    from: usize,
    to: usize,
    direction: &'static str,
    /// Без него играть без конца.
    #[serde(skip_serializing_if = "Option::is_none")]
    repeat: Option<String>,
}

fn place(rect: Rect) -> Place {
    Place { x: rect.x, y: rect.y, w: rect.width, h: rect.height }
}

/// Рисует лист и описывает его.
pub fn build(doc: &Document, tag: Option<TagId>, scale: u32, options: &SheetOptions, name: &str) -> Result<(Picture, Description), FileError> {
    let ids = frames_of(doc, tag)?;
    let shots = ids.iter().map(|&frame| shot(doc, frame, None, scale)).collect::<Result<Vec<_>, _>>()?;
    let whole = Rect::new(0, 0, shots[0].width, shots[0].height);
    let packed = options.layout == Layout::Packed;
    let areas: Vec<Rect> = shots.iter().map(|shot| if options.trim || packed { shot.drawn().unwrap_or(Rect::new(0, 0, 1, 1)) } else { whole }).collect();
    let (places, size) = if packed { dense(&shots, &areas, options)? } else { grid(&areas, options) };
    let mut picture = Picture::empty(size.0, size.1)?;
    let pivot = options.pivot.map(|id| pivot(doc, id)).transpose()?;
    let mut frames = Vec::new();
    for (index, ((shot, area), &(x, y))) in shots.iter().zip(&areas).zip(&places).enumerate() {
        let at = Rect::new(x as i32, y as i32, area.width, area.height);
        picture.paste(shot, *area, x, y);
        extrude(&mut picture, at, options.extrude);
        frames.push(Described {
            filename: format!("{name} {index}"),
            frame: place(at),
            rotated: false,
            trimmed: *area != whole,
            sprite_source_size: place(*area),
            source_size: Size { w: whole.width, h: whole.height },
            duration: duration(doc, ids[index]),
            pivot,
        });
    }
    let meta = Meta {
        app: "YoPix",
        image: format!("{name}.png"),
        format: "RGBA8888",
        size: Size { w: picture.width, h: picture.height },
        scale: scale.to_string(),
        frame_tags: tags(doc, &ids),
        slices: doc.slices().iter().map(|slice| described(slice, scale)).collect(),
    };
    Ok((picture, Description { frames, meta }))
}

type Spot = (u32, u32);

/// Одинаковые клетки по строкам. Отдаёт углы кадров и размер листа.
fn grid(areas: &[Rect], options: &SheetOptions) -> (Vec<Spot>, Spot) {
    let cell = (areas.iter().map(|a| a.width).max().unwrap_or(1), areas.iter().map(|a| a.height).max().unwrap_or(1));
    let count = areas.len() as u32;
    let columns = if options.columns == 0 { count.isqrt() + u32::from(count.isqrt().pow(2) < count) } else { options.columns.min(count) };
    let margin = options.extrude.saturating_mul(2).saturating_add(options.spacing);
    let side = |cells: u32, size: u32| {
        let inside = u64::from(cells) * (u64::from(size) + u64::from(margin)) - u64::from(options.spacing);
        u32::try_from(inside + u64::from(options.padding) * 2).unwrap_or(u32::MAX)
    };
    // Слишком большой лист отвергнет создание картинки, а до тех пор числа не должны переполниться.
    let start = |cell_index: u32, size: u32| options.padding.saturating_add(options.extrude).saturating_add(cell_index.saturating_mul(size.saturating_add(margin)));
    let places = (0..count).map(|index| (start(index % columns, cell.0), start(index / columns, cell.1))).collect();
    (places, (side(columns, cell.0), side(count.div_ceil(columns), cell.1)))
}

/// Плотная укладка: кадры с одинаковыми пикселями занимают одно место.
fn dense(shots: &[Picture], areas: &[Rect], options: &SheetOptions) -> Result<(Vec<Spot>, Spot), FileError> {
    let pixels: Vec<(u32, Vec<u8>)> = shots.iter().zip(areas).map(|(shot, area)| (area.width, shot.cut(*area))).collect();
    let first: Vec<usize> = pixels.iter().map(|own| pixels.iter().position(|other| other == own).unwrap_or(0)).collect();
    let mut unique = first.clone();
    unique.sort_unstable();
    unique.dedup();
    let around = options.extrude.saturating_mul(2).saturating_add(options.spacing);
    let sizes: Vec<Spot> = unique.iter().map(|&index| (areas[index].width.saturating_add(around), areas[index].height.saturating_add(around))).collect();
    let max = MAX_SIDE.saturating_sub(options.padding.saturating_mul(2)).saturating_add(options.spacing);
    let too_big = Error::Limit { what: "сторона картинки", max: u64::from(MAX_SIDE) };
    if sizes.iter().any(|size| size.0.max(size.1) > max) {
        return Err(too_big.into());
    }
    let (spots, size) = pack(&sizes, max).ok_or(too_big)?;
    let edge = options.padding + options.extrude;
    let place = |index: usize| { let (x, y) = spots[unique.binary_search(&first[index]).unwrap_or(0)]; (x + edge, y + edge) };
    let whole = |side: u32| side - options.spacing + options.padding * 2;
    Ok(((0..shots.len()).map(place).collect(), (whole(size.0), whole(size.1))))
}

/// Точка опоры области в долях холста: так её читают движки.
fn pivot(doc: &Document, id: u32) -> Result<Point<f64>, FileError> {
    let slice = doc.slices().iter().find(|slice| slice.id.0 == id).ok_or(Error::UnknownSlice(id))?;
    let [x, y] = slice.pivot.unwrap_or([0, 0]);
    let part = |at: i32, side: u32| f64::from(at) / f64::from(side);
    Ok(Point { x: part(slice.x + x, doc.canvas().width), y: part(slice.y + y, doc.canvas().height) })
}

fn described(slice: &Slice, scale: u32) -> SliceInfo {
    let far = |at: i32| at * scale as i32;
    let bounds = Place { x: far(slice.x), y: far(slice.y), w: slice.width * scale, h: slice.height * scale };
    let center = slice.center.map(|[x, y, w, h]| Place { x: (x * scale) as i32, y: (y * scale) as i32, w: w * scale, h: h * scale });
    SliceInfo { name: slice.name.clone(), keys: [SliceKey { frame: 0, bounds, center, pivot: slice.pivot.map(|[x, y]| Point { x: far(x), y: far(y) }) }] }
}

/// Теги, которые целиком попали на лист.
fn tags(doc: &Document, ids: &[FrameId]) -> Vec<TagInfo> {
    let at = |frame: FrameId| ids.iter().position(|&id| id == frame);
    let described = doc.tags().iter().filter_map(|tag| {
        let direction = match tag.direction {
            Direction::Forward => "forward",
            Direction::Reverse => "reverse",
            Direction::PingPong => "pingpong",
        };
        let repeat = (tag.repeat > 0).then(|| tag.repeat.to_string());
        Some(TagInfo { name: tag.name.clone(), from: at(tag.from)?, to: at(tag.to)?, direction, repeat })
    });
    described.collect()
}

/// Повторяет крайние пиксели прямоугольника наружу.
pub fn extrude(picture: &mut Picture, rect: Rect, by: u32) {
    if by == 0 {
        return;
    }
    let (left, top, width) = (rect.x as u32, rect.y as u32, picture.width);
    let pixels = picture.bytes.as_chunks_mut::<4>().0;
    for (y, x) in (top - by..top + rect.height + by).flat_map(|y| (left - by..left + rect.width + by).map(move |x| (y, x))) {
        let from = y.clamp(top, top + rect.height - 1) * width + x.clamp(left, left + rect.width - 1);
        pixels[(y * width + x) as usize] = pixels[from as usize];
    }
}
