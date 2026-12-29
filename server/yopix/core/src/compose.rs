//! Сборка кадра из слоёв. Одна на всех: холст редактора, просмотр для Claude и экспорт.

use crate::blend::{blend, Blend};
use crate::color::{scale, ColorMode, Pixel, Rgba};
use crate::document::{Document, FrameId, Kind, Layer, LayerId};
use crate::{Error, Rect};

/// Складывает видимые слои кадра снизу вверх, вместе с образцами для срисовывания: так рисунок виден в редакторе.
///
/// `region` это часть холста, целиком внутри него. Возвращает её пиксели RGBA строками сверху вниз, по четыре байта,
/// цвет не умножен на непрозрачность. Документ не меняется.
pub fn compose(doc: &Document, frame: FrameId, region: Rect) -> Result<Vec<u8>, Error> {
    check(doc, frame, region)?;
    Ok(stack(doc, frame, region, None, &|_| true))
}

/// То же без образцов: так рисунок попадёт в игру.
pub fn compose_final(doc: &Document, frame: FrameId, region: Rect) -> Result<Vec<u8>, Error> {
    check(doc, frame, region)?;
    Ok(stack(doc, frame, region, None, &|layer| layer.kind != Kind::Reference))
}

/// Один слой или одна группа, даже если они скрыты. Режим наложения самого слоя не важен: под ним ничего нет.
pub fn compose_layer(doc: &Document, layer: LayerId, frame: FrameId, region: Rect) -> Result<Vec<u8>, Error> {
    let layer = doc.layers().iter().find(|l| l.id == layer).ok_or_else(|| Error::UnknownLayer(layer.0.to_string()))?;
    check(doc, frame, region)?;
    let mut picture = if layer.kind == Kind::Group { stack(doc, frame, region, Some(layer.id), &|_| true) } else { plain(doc, layer, frame, region) };
    fade(&mut picture, layer.opacity);
    Ok(picture)
}

fn check(doc: &Document, frame: FrameId, region: Rect) -> Result<(), Error> {
    if !doc.frames().iter().any(|f| f.id == frame) {
        return Err(Error::UnknownFrame(frame.0.to_string()));
    }
    if region.area() == 0 || !doc.canvas().contains(&region) { Err(Error::OutsideCanvas) } else { Ok(()) }
}

/// Видимые слои внутри `parent` (без него все, что не в группах). Место может быть и за холстом.
pub(crate) fn stack(doc: &Document, frame: FrameId, region: Rect, parent: Option<LayerId>, wanted: &dyn Fn(&Layer) -> bool) -> Vec<u8> {
    let mut out = vec![0; region.area() as usize * 4];
    add(doc, frame, region, parent, wanted, &mut out);
    out
}

fn add(doc: &Document, frame: FrameId, region: Rect, parent: Option<LayerId>, wanted: &dyn Fn(&Layer) -> bool, out: &mut [u8]) {
    for layer in doc.layers().iter().filter(|layer| layer.parent == parent && layer.visible && wanted(layer)) {
        if layer.kind != Kind::Group {
            draw(doc, layer, frame, region, out);
        } else if (layer.opacity, layer.blend) == (255, Blend::Normal) {
            // Группа без своих настроек только хранит слои: их режимы видят всё, что ниже группы.
            add(doc, frame, region, Some(layer.id), wanted, out);
        } else {
            let inside = stack(doc, frame, region, Some(layer.id), wanted);
            for (target, &top) in out.as_chunks_mut::<4>().0.iter_mut().zip(inside.as_chunks::<4>().0) {
                let [r, g, b, a] = top;
                *target = blend(layer.blend, *target, [r, g, b, scale(a, layer.opacity)]);
            }
        }
    }
}

/// Накладывает содержимое слоя.
fn draw(doc: &Document, layer: &Layer, frame: FrameId, region: Rect, out: &mut [u8]) {
    let Some((_, cel)) = doc.cel(layer.id, frame) else { return };
    let Some(area) = cel.rect().intersect(&region) else { return };
    let opacity = scale(cel.opacity, layer.opacity);
    for y in area.y..area.bottom() as i32 {
        let start = ((y - region.y) as usize * region.width as usize + (area.x - region.x) as usize) * 4;
        let row = &mut out[start..start + area.width as usize * 4];
        for (target, x) in row.as_chunks_mut::<4>().0.iter_mut().zip(area.x..) {
            let mut top = color_of(doc, cel.pixels.pixel((x - cel.x) as u32, (y - cel.y) as u32));
            top[3] = scale(top[3], opacity);
            *target = blend(layer.blend, *target, top);
        }
    }
}

/// Содержимое слоя с непрозрачностью Cel, но без настроек самого слоя.
fn plain(doc: &Document, layer: &Layer, frame: FrameId, region: Rect) -> Vec<u8> {
    let mut out = vec![0; region.area() as usize * 4];
    draw(doc, &Layer { opacity: 255, blend: Blend::Normal, ..layer.clone() }, frame, region, &mut out);
    out
}

fn fade(picture: &mut [u8], opacity: u8) {
    for pixel in picture.as_chunks_mut::<4>().0 {
        pixel[3] = scale(pixel[3], opacity);
    }
}

/// Цвет пикселя документа.
pub(crate) fn color_of(doc: &Document, pixel: Pixel) -> Rgba {
    match doc.mode() {
        ColorMode::Rgba | ColorMode::Grayscale => pixel,
        ColorMode::Indexed { transparent } if pixel[0] == transparent => [0; 4],
        ColorMode::Indexed { .. } => doc.palette()[usize::from(pixel[0])],
    }
}
