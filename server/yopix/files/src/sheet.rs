//! Лист кадров: одна картинка и описание к ней.
//!
//! Описание в том же виде, в каком его пишут TexturePacker и Aseprite («JSON array»): его читают Phaser, PixiJS и другие движки.

use serde::{Deserialize, Serialize};
use yopix_core::{Direction, Document, FrameId, Rect, TagId};

use crate::export::{duration, frames_of, shot};
use crate::picture::Picture;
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
    let areas: Vec<Rect> = shots.iter().map(|shot| if options.trim { shot.drawn().unwrap_or(Rect::new(0, 0, 1, 1)) } else { whole }).collect();
    let cell = (areas.iter().map(|a| a.width).max().unwrap_or(1), areas.iter().map(|a| a.height).max().unwrap_or(1));
    let count = shots.len() as u32;
    let columns = if options.columns == 0 { count.isqrt() + u32::from(count.isqrt().pow(2) < count) } else { options.columns.min(count) };
    let margin = options.extrude.saturating_mul(2).saturating_add(options.spacing);
    let side = |cells: u32, size: u32| {
        let inside = u64::from(cells) * (u64::from(size) + u64::from(margin)) - u64::from(options.spacing);
        u32::try_from(inside + u64::from(options.padding) * 2).unwrap_or(u32::MAX)
    };
    let mut picture = Picture::empty(side(columns, cell.0), side(count.div_ceil(columns), cell.1))?;
    let mut frames = Vec::new();
    for (index, (shot, area)) in shots.iter().zip(&areas).enumerate() {
        let start = |cell_index: u32, size: u32| options.padding + options.extrude + cell_index * (size + margin);
        let at = Rect::new(start(index as u32 % columns, cell.0) as i32, start(index as u32 / columns, cell.1) as i32, area.width, area.height);
        picture.paste(shot, *area, at.x as u32, at.y as u32);
        extrude(&mut picture, at, options.extrude);
        frames.push(Described {
            filename: format!("{name} {index}"),
            frame: place(at),
            rotated: false,
            trimmed: *area != whole,
            sprite_source_size: place(*area),
            source_size: Size { w: whole.width, h: whole.height },
            duration: duration(doc, ids[index]),
        });
    }
    let meta = Meta {
        app: "YoPix",
        image: format!("{name}.png"),
        format: "RGBA8888",
        size: Size { w: picture.width, h: picture.height },
        scale: scale.to_string(),
        frame_tags: tags(doc, &ids),
    };
    Ok((picture, Description { frames, meta }))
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
fn extrude(picture: &mut Picture, rect: Rect, by: u32) {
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
