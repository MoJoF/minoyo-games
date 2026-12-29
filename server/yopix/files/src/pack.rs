//! Плотная укладка прямоугольников. Одинаковый набор размеров всегда ложится одинаково.

/// Ширина и высота или место на листе.
type Pair = (u32, u32);
/// Место каждого прямоугольника и размер листа.
type Packed = (Vec<Pair>, Pair);

/// Места прямоугольников и размер листа. Крупные ложатся первыми, каждый как можно выше, потом левее.
///
/// Перебирает разные ширины листа и берёт ту, при которой он меньше по площади.
pub fn pack(sizes: &[Pair], max_side: u32) -> Option<Packed> {
    let mut order: Vec<usize> = (0..sizes.len()).collect();
    order.sort_by_key(|&index| (std::cmp::Reverse(sizes[index].1), std::cmp::Reverse(sizes[index].0), index));
    let area: u64 = sizes.iter().map(|&(w, h)| u64::from(w) * u64::from(h)).sum();
    let widest = sizes.iter().map(|size| size.0).max()?;
    let least = widest.max(area.isqrt() as u32);
    // Полоса вдвое шире квадрата уже не бывает выгоднее: дальше не ищем.
    let step = (least / 16).max(1);
    let widths = (0..=16).map(|times| widest.max(least / 2 + step * times * 3 / 2)).chain([widest]);
    let tries = widths.filter(|&width| width <= max_side).map(|width| lay(sizes, &order, width)).filter(|(_, (_, height))| *height <= max_side);
    tries.min_by_key(|(_, (width, height))| (u64::from(*width) * u64::from(*height), (*width).max(*height), *width))
}

/// Укладывает на лист такой ширины. `skyline` это ступеньки: с какого места по горизонтали какая высота занята.
fn lay(sizes: &[Pair], order: &[usize], width: u32) -> Packed {
    let mut places = vec![(0, 0); sizes.len()];
    let mut skyline: Vec<Pair> = vec![(0, 0)];
    let (mut right, mut bottom) = (0, 0);
    for &index in order {
        let (w, h) = sizes[index];
        let height_at = |x: u32| skyline.iter().enumerate().filter(|&(i, &(from, _))| from < x + w && skyline.get(i + 1).is_none_or(|next| next.0 > x)).map(|(_, &(_, top))| top).max().unwrap_or(0);
        let (y, x) = skyline.iter().map(|&(x, _)| x).filter(|x| x + w <= width).map(|x| (height_at(x), x)).min().unwrap_or((bottom, 0));
        places[index] = (x, y);
        (right, bottom) = (right.max(x + w), bottom.max(y + h));
        // Новая ступенька закрывает всё, что под ней, а справа продолжается прежняя высота.
        let after = skyline.iter().rev().find(|&&(from, _)| from <= x + w).map_or(0, |&(_, top)| top);
        skyline.retain(|&(from, _)| from < x || from > x + w);
        skyline.push((x, y + h));
        if x + w < width {
            skyline.push((x + w, after));
        }
        skyline.sort_unstable();
    }
    (places, (right, bottom))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rectangles_never_overlap() {
        let mut seed = 7u64;
        let mut roll = |sides: u64| {
            seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
            (seed >> 33) as u32 % sides as u32
        };
        for _ in 0..200 {
            let sizes: Vec<(u32, u32)> = (0..1 + roll(30)).map(|_| (1 + roll(20), 1 + roll(20))).collect();
            let (places, (width, height)) = pack(&sizes, 4096).unwrap();
            let mut taken = vec![false; (width * height) as usize];
            for (&(x, y), &(w, h)) in places.iter().zip(&sizes) {
                for (column, row) in (0..h).flat_map(|row| (0..w).map(move |column| (x + column, y + row))) {
                    assert!(column < width && row < height, "за краем листа");
                    assert!(!std::mem::replace(&mut taken[(row * width + column) as usize], true), "наложились");
                }
            }
            assert_eq!(pack(&sizes, 4096).unwrap().0, places);
        }
        assert_eq!(pack(&[(4, 4); 4], 4096).unwrap().1, (8, 8));
        assert!(pack(&[(50, 1)], 40).is_none());
    }
}
