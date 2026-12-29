//! Сокращение числа цветов: для GIF и для перевода рисунка в палитру.

use std::collections::BTreeMap;

use crate::color::Rgba;

/// Сколько раз встречается каждый непрозрачный цвет в пикселях RGBA.
pub fn color_counts<'a>(pictures: impl IntoIterator<Item = &'a [u8]>) -> BTreeMap<Rgba, u64> {
    let mut counts = BTreeMap::new();
    for pixel in pictures.into_iter().flat_map(|bytes| bytes.as_chunks::<4>().0).filter(|pixel| pixel[3] > 0) {
        *counts.entry(*pixel).or_insert(0) += 1;
    }
    counts
}

/// Не больше `max` цветов, которыми можно передать картинку. Если цветов и так хватает, возвращает их все.
///
/// Делит цвета пополам по самому широкому каналу, пока частей не станет `max`, и берёт из каждой цвет, ближайший к среднему.
/// Поэтому в палитре остаются настоящие цвета рисунка, а не средние между ними. Порядок от тёмных к светлым.
pub fn reduce(counts: &BTreeMap<Rgba, u64>, max: usize) -> Vec<Rgba> {
    let mut boxes: Vec<Vec<(Rgba, u64)>> = vec![counts.iter().map(|(&color, &count)| (color, count)).collect()];
    boxes.retain(|colors| !colors.is_empty() && max > 0);
    while boxes.len() < max {
        // Делим там, где цвета расходятся сильнее всего с учётом того, сколько ими нарисовано.
        let worst = (0..boxes.len()).filter(|&i| boxes[i].len() > 1).max_by_key(|&i| {
            let weight: u64 = boxes[i].iter().map(|(_, count)| count).sum();
            (u64::from(widest(&boxes[i]).1).pow(2) * weight, std::cmp::Reverse(i))
        });
        let Some(index) = worst else { break };
        let mut colors = boxes.swap_remove(index);
        let channel = widest(&colors).0;
        colors.sort_by_key(|(color, _)| (color[channel], *color));
        let half = colors.iter().map(|(_, count)| count).sum::<u64>() / 2;
        let mut passed = 0;
        let middle = colors.iter().position(|(_, count)| {
            passed += count;
            passed > half
        });
        let rest = colors.split_off(middle.unwrap_or(0).clamp(1, colors.len() - 1));
        boxes.extend([colors, rest]);
    }
    let mut chosen: Vec<Rgba> = boxes.iter().filter_map(|colors| central(colors)).collect();
    chosen.sort_by_key(|&[r, g, b, a]| (u32::from(r) * 3 + u32::from(g) * 6 + u32::from(b), [r, g, b, a]));
    chosen
}

/// Цвет, ближайший к среднему с учётом того, сколько каким нарисовано.
fn central(colors: &[(Rgba, u64)]) -> Option<Rgba> {
    let total: u64 = colors.iter().map(|(_, count)| count).sum();
    let mean = |channel: usize| colors.iter().map(|(color, count)| u64::from(color[channel]) * count).sum::<u64>() / total.max(1);
    let middle: [u64; 4] = std::array::from_fn(mean);
    let distance = |color: &Rgba| color.iter().zip(middle).map(|(&c, m)| u64::from(c).abs_diff(m).pow(2)).sum::<u64>();
    colors.iter().min_by_key(|(color, count)| (distance(color), std::cmp::Reverse(*count), *color)).map(|(color, _)| *color)
}

/// Канал с самым большим разбросом и сам разброс.
fn widest(colors: &[(Rgba, u64)]) -> (usize, u8) {
    let spread = |channel: usize| {
        let values = colors.iter().map(|(color, _)| color[channel]);
        values.clone().max().unwrap_or(0) - values.min().unwrap_or(0)
    };
    (0..4).map(|channel| (channel, spread(channel))).max_by_key(|&(channel, spread)| (spread, std::cmp::Reverse(channel))).unwrap_or((0, 0))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn few_colors_stay() {
        let bytes = [[9, 9, 9, 255], [200, 0, 0, 255], [9, 9, 9, 255], [0, 0, 0, 0]].concat();
        let counts = color_counts([&bytes[..]]);
        assert_eq!(counts[&[9, 9, 9, 255]], 2);
        assert_eq!(reduce(&counts, 16), [[9, 9, 9, 255], [200, 0, 0, 255]]);
        assert!(reduce(&counts, 0).is_empty());
        assert!(reduce(&BTreeMap::new(), 4).is_empty());
    }

    #[test]
    fn many_colors_become_few_real_ones() {
        let counts: BTreeMap<Rgba, u64> = (0..=255u8).map(|v| ([v, v / 2, 0, 255], u64::from(v) + 1)).collect();
        for max in [1, 2, 7, 255] {
            let palette = reduce(&counts, max);
            assert_eq!(palette.len(), max);
            assert!(palette.iter().all(|color| counts.contains_key(color)));
        }
        assert!(reduce(&counts, 2)[0][0] < 160 && reduce(&counts, 2)[1][0] > 200, "часть тёмная, часть светлая");
    }
}
