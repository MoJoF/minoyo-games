//! Сборка кадра из слоёв. Одна на всех: холст редактора, просмотр для Claude и экспорт.

use crate::color::{over, scale, ColorMode, Pixel, Rgba};
use crate::document::{Document, FrameId, Layer, LayerId};
use crate::{Error, Rect};

/// Складывает видимые слои кадра снизу вверх.
///
/// `region` это часть холста, целиком внутри него. Возвращает её пиксели RGBA строками сверху вниз, по четыре байта,
/// цвет не умножен на непрозрачность. Документ не меняется.
pub fn compose(doc: &Document, frame: FrameId, region: Rect) -> Result<Vec<u8>, Error> {
    stack(doc, frame, region, |layer| layer.visible)
}

/// То же самое, но из одного слоя, даже скрытого.
pub fn compose_layer(doc: &Document, layer: LayerId, frame: FrameId, region: Rect) -> Result<Vec<u8>, Error> {
    if !doc.layers().iter().any(|l| l.id == layer) {
        return Err(Error::UnknownLayer(layer.0.to_string()));
    }
    stack(doc, frame, region, |l| l.id == layer)
}

fn stack(doc: &Document, frame: FrameId, region: Rect, shown: impl Fn(&Layer) -> bool) -> Result<Vec<u8>, Error> {
    if !doc.frames().iter().any(|f| f.id == frame) {
        return Err(Error::UnknownFrame(frame.0.to_string()));
    }
    if region.area() == 0 || !doc.canvas().contains(&region) {
        return Err(Error::OutsideCanvas);
    }
    let mut out = vec![0; region.area() as usize * 4];
    for layer in doc.layers().iter().filter(|layer| shown(layer)) {
        let Some((_, cel)) = doc.cel(layer.id, frame) else { continue };
        let Some(area) = cel.rect().intersect(&region) else { continue };
        let opacity = scale(cel.opacity, layer.opacity);
        for y in area.y..area.bottom() as i32 {
            let start = ((y - region.y) as usize * region.width as usize + (area.x - region.x) as usize) * 4;
            let row = &mut out[start..start + area.width as usize * 4];
            for (target, x) in row.as_chunks_mut::<4>().0.iter_mut().zip(area.x..) {
                let mut top = color_of(doc, cel.pixels.pixel((x - cel.x) as u32, (y - cel.y) as u32));
                top[3] = scale(top[3], opacity);
                *target = over(*target, top);
            }
        }
    }
    Ok(out)
}

/// Цвет пикселя документа.
pub(crate) fn color_of(doc: &Document, pixel: Pixel) -> Rgba {
    match doc.mode() {
        ColorMode::Rgba => pixel,
        ColorMode::Indexed { transparent } if pixel[0] == transparent => [0; 4],
        ColorMode::Indexed { .. } => doc.palette()[usize::from(pixel[0])],
    }
}
