//! PNG и GIF: чтение и запись.

use std::borrow::Cow;
use std::collections::HashMap;
use std::io::Cursor;

use yopix_core::{color_counts, reduce, Error, Limits, Rect, Rgba};

use crate::picture::Picture;
use crate::FileError;

/// Пустой кадр GIF всё равно состоит хотя бы из одного прозрачного пикселя.
const EMPTY_FRAME: Rect = Rect { x: 0, y: 0, width: 1, height: 1 };

/// Пишет PNG. Если все цвета есть в `palette`, картинка сохраняется с палитрой и её порядок не меняется.
pub fn write_png(picture: &Picture, palette: &[Rgba]) -> Result<Vec<u8>, FileError> {
    let mut out = Vec::new();
    let mut encoder = png::Encoder::new(&mut out, picture.width, picture.height);
    encoder.set_depth(png::BitDepth::Eight);
    let indexes = indexed(picture, palette);
    if indexes.is_some() {
        encoder.set_color(png::ColorType::Indexed);
        encoder.set_palette(palette.iter().flat_map(|c| [c[0], c[1], c[2]]).collect::<Vec<u8>>());
        encoder.set_trns(palette.iter().map(|c| c[3]).collect::<Vec<u8>>());
    } else {
        encoder.set_color(png::ColorType::Rgba);
    }
    let mut writer = encoder.write_header().map_err(FileError::broken)?;
    writer.write_image_data(indexes.as_deref().unwrap_or(&picture.bytes)).map_err(FileError::broken)?;
    writer.finish().map_err(FileError::broken)?;
    Ok(out)
}

/// Номера цветов вместо самих цветов; None, если какого-то цвета в палитре нет.
fn indexed(picture: &Picture, palette: &[Rgba]) -> Option<Vec<u8>> {
    let mut numbers = HashMap::new();
    for (index, color) in palette.iter().enumerate().rev() {
        numbers.insert(*color, index as u8);
    }
    picture.pixels().iter().map(|pixel| numbers.get(pixel).copied()).collect()
}

/// Читает PNG любого вида. Вторым возвращает палитру, если она была.
pub fn read_png(bytes: &[u8], limits: &Limits) -> Result<(Picture, Vec<Rgba>), FileError> {
    let mut decoder = png::Decoder::new_with_limits(Cursor::new(bytes), png::Limits { bytes: limits.pixel_bytes });
    decoder.set_transformations(png::Transformations::normalize_to_color8() | png::Transformations::ALPHA);
    let mut reader = decoder.read_info().map_err(FileError::broken)?;
    let info = reader.info();
    let mut picture = Picture::empty(info.width, info.height)?;
    let clear = info.trns.clone().unwrap_or_default();
    let palette = match (&info.palette, info.color_type) {
        (Some(colors), png::ColorType::Indexed) => {
            let alpha = |index: usize| clear.get(index).copied().unwrap_or(255);
            colors.as_chunks::<3>().0.iter().enumerate().map(|(i, c)| tidy([c[0], c[1], c[2], alpha(i)])).collect()
        }
        _ => Vec::new(),
    };
    let size = reader.output_buffer_size().ok_or_else(|| FileError::broken("слишком большая картинка"))?;
    let mut raw = vec![0; size];
    let frame = reader.next_frame(&mut raw).map_err(FileError::broken)?;
    let raw = &raw[..frame.buffer_size()];
    match frame.color_type {
        png::ColorType::Rgba => picture.bytes.copy_from_slice(raw),
        png::ColorType::GrayscaleAlpha => {
            for (target, source) in picture.bytes.as_chunks_mut::<4>().0.iter_mut().zip(raw.as_chunks::<2>().0) {
                *target = [source[0], source[0], source[0], source[1]];
            }
        }
        other => return Err(FileError::broken(format!("неожиданный вид пикселей {other:?}"))),
    }
    Ok((picture, palette))
}

fn tidy(color: Rgba) -> Rgba {
    if color[3] == 0 { [0; 4] } else { color }
}

/// Пишет GIF. `frames`: картинки одного размера и длительность каждой в миллисекундах. `repeat`: 0 значит без конца.
///
/// В GIF один цвет палитры прозрачный, полупрозрачности нет: пиксель плотнее половины становится сплошным.
/// Если цветов больше 255, остаются самые важные.
pub fn write_gif(frames: &[(Picture, u32)], repeat: u16) -> Result<Vec<u8>, FileError> {
    let Some((first, _)) = frames.first() else { return Err(FileError::broken("нет ни одного кадра")) };
    let side = |length: u32| u16::try_from(length).map_err(|_| FileError::broken("картинка больше, чем бывает GIF"));
    let (width, height) = (side(first.width)?, side(first.height)?);
    let solid: Vec<Picture> = frames.iter().map(|(picture, _)| solid(picture)).collect();
    let counts = color_counts(solid.iter().map(|picture| &picture.bytes[..]));
    let palette = reduce(&counts, 255);
    let numbers: HashMap<Rgba, u8> = counts.keys().map(|&color| (color, closest(&palette, color))).collect();
    // Прозрачный цвет последний: номера настоящих цветов не сдвигаются.
    let clear = palette.len() as u8;
    let colors: Vec<u8> = palette.iter().flat_map(|c| [c[0], c[1], c[2]]).chain([0, 0, 0]).collect();

    let mut out = Vec::new();
    let mut encoder = gif::Encoder::new(&mut out, width, height, &colors).map_err(FileError::broken)?;
    match repeat {
        0 => encoder.set_repeat(gif::Repeat::Infinite).map_err(FileError::broken)?,
        1 => {}
        more => encoder.set_repeat(gif::Repeat::Finite(more - 1)).map_err(FileError::broken)?,
    }
    // Время в GIF считается сотыми долями секунды. Остаток переносим на следующий кадр, чтобы анимация не отставала.
    let mut late = 0;
    for (picture, (_, duration)) in solid.iter().zip(frames) {
        let wanted = i64::from(*duration) + late;
        let delay = ((wanted + 5) / 10).clamp(2, i64::from(u16::MAX));
        late = wanted - delay * 10;
        let area = picture.drawn().unwrap_or(EMPTY_FRAME);
        let mut cropped = Picture::empty(area.width, area.height)?;
        cropped.paste(picture, area, 0, 0);
        let buffer = cropped.pixels().iter().map(|pixel| if pixel[3] == 0 { clear } else { numbers[pixel] }).collect::<Vec<u8>>();
        let frame = gif::Frame {
            delay: delay as u16,
            dispose: gif::DisposalMethod::Background,
            transparent: Some(clear),
            left: area.x as u16,
            top: area.y as u16,
            width: area.width as u16,
            height: area.height as u16,
            buffer: Cow::Owned(buffer),
            ..gif::Frame::default()
        };
        encoder.write_frame(&frame).map_err(FileError::broken)?;
    }
    drop(encoder);
    Ok(out)
}

/// Картинка без полупрозрачности.
fn solid(picture: &Picture) -> Picture {
    let bytes = picture.pixels().iter().flat_map(|&[r, g, b, a]| if a < 128 { [0; 4] } else { [r, g, b, 255] }).collect();
    Picture { width: picture.width, height: picture.height, bytes }
}

fn closest(palette: &[Rgba], color: Rgba) -> u8 {
    let distance = |c: &Rgba| (0..3).map(|i| i32::from(c[i]).abs_diff(i32::from(color[i])).pow(2) * [3, 6, 2][i]).sum::<u32>();
    palette.iter().enumerate().min_by_key(|(_, c)| distance(c)).map_or(0, |(index, _)| index as u8)
}

/// Читает GIF: кадры на полном холсте и их длительность в миллисекундах.
pub fn read_gif(bytes: &[u8], limits: &Limits) -> Result<Vec<(Picture, u32)>, FileError> {
    let mut options = gif::DecodeOptions::new();
    options.set_color_output(gif::ColorOutput::RGBA);
    options.set_memory_limit(gif::MemoryLimit::Bytes(std::num::NonZeroU64::new(limits.pixel_bytes as u64).unwrap_or(std::num::NonZeroU64::MIN)));
    let mut decoder = options.read_info(Cursor::new(bytes)).map_err(FileError::broken)?;
    let mut canvas = Picture::empty(u32::from(decoder.width()), u32::from(decoder.height()))?;
    let mut frames: Vec<(Picture, u32)> = Vec::new();
    while let Some(frame) = decoder.read_next_frame().map_err(FileError::broken)? {
        if frames.len() >= limits.frames {
            return Err(Error::Limit { what: "кадры", max: limits.frames as u64 }.into());
        }
        if (frames.len() + 1) * canvas.bytes.len() > limits.pixel_bytes {
            return Err(Error::Limit { what: "пиксели документа", max: limits.pixel_bytes as u64 }.into());
        }
        let before = (frame.dispose == gif::DisposalMethod::Previous).then(|| canvas.clone());
        let (left, top, width) = (u32::from(frame.left), u32::from(frame.top), u32::from(frame.width));
        let inside = |index: usize| {
            let (x, y) = (left + index as u32 % width, top + index as u32 / width);
            (x < canvas.width && y < canvas.height).then(|| (y * canvas.width + x) as usize)
        };
        let places: Vec<Option<usize>> = (0..frame.buffer.len() / 4).map(inside).collect();
        let target = canvas.bytes.as_chunks_mut::<4>().0;
        for (place, pixel) in places.iter().zip(frame.buffer.as_chunks::<4>().0).filter(|(_, pixel)| pixel[3] > 0) {
            if let Some(place) = place {
                target[*place] = *pixel;
            }
        }
        // Браузеры показывают слишком короткие кадры десятую долю секунды; так же и мы.
        let duration = if frame.delay < 2 { 100 } else { u32::from(frame.delay) * 10 };
        let background = frame.dispose == gif::DisposalMethod::Background;
        frames.push((canvas.clone(), duration));
        if background {
            let target = canvas.bytes.as_chunks_mut::<4>().0;
            places.iter().flatten().for_each(|&place| target[place] = [0; 4]);
        }
        if let Some(before) = before {
            canvas = before;
        }
    }
    if frames.is_empty() { Err(FileError::broken("нет ни одного кадра")) } else { Ok(frames) }
}
