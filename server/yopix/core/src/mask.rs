//! Растеризация фигур. Фигура сначала превращается в маску, потом маска красится один раз:
//! полупрозрачный мазок не темнеет там, где он пересёк сам себя.

use serde::Deserialize;

use crate::Rect;

/// Форма кисти.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Brush {
    #[default]
    Square,
    Round,
}

/// Какие пиксели холста закрывает фигура.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Mask {
    rect: Rect,
    bits: Vec<bool>,
}

impl Mask {
    /// Прямоугольник, вне которого маска пуста.
    pub fn rect(&self) -> Rect {
        self.rect
    }

    /// Маска, где пиксель закрыт, если так говорит `covers`.
    pub fn new(rect: Rect, covers: impl Fn(i32, i32) -> bool) -> Mask {
        Mask { rect, bits: cells(rect).map(|(x, y)| covers(x, y)).collect() }
    }

    /// Закрыт ли пиксель. За пределами `rect` не закрыт никакой.
    pub fn covers(&self, x: i32, y: i32) -> bool {
        self.rect.contains(&Rect::new(x, y, 1, 1)) && self.bits[self.offset(x, y)]
    }

    /// Ломаная через точки по порядку; одна точка даёт один пиксель. None, если на холст `clip` ничего не попало.
    ///
    /// Толстая линия это след кисти `size`×`size`; у чётной кисти точка чуть правее и ниже середины.
    pub fn path(points: &[[i32; 2]], closed: bool, line: Line, clip: Rect) -> Option<Mask> {
        let bounds = points.iter().map(|&[x, y]| Rect::new(x, y, 1, 1)).reduce(|a, b| a.union(&b))?;
        let (size, half) = (line.size, (line.size / 2) as i32);
        let wide = Rect::new(bounds.x - half, bounds.y - half, bounds.width + size - 1, bounds.height + size - 1);
        let mut mask = Mask::empty(wide.intersect(&clip)?);
        let mut trace = trace(points, closed);
        if line.pixel_perfect && size == 1 {
            trace = without_corners(trace);
        }
        let brush = brush_cells(line.brush, size);
        for [x, y] in trace {
            for &[dx, dy] in &brush {
                mask.set(x + dx - half, y + dy - half);
            }
        }
        mask.or_none()
    }

    /// Замкнутый многоугольник, залитый или контуром. Внутри то, вокруг чего граница прошла нечётное число раз.
    pub fn polygon(points: &[[i32; 2]], filled: bool, clip: Rect) -> Option<Mask> {
        let bounds = points.iter().map(|&[x, y]| Rect::new(x, y, 1, 1)).reduce(|a, b| a.union(&b))?;
        let mut mask = Mask::empty(bounds.intersect(&clip)?);
        // Каждую сторону ведём сверху вниз: тогда симметричный многоугольник остаётся симметричным.
        for (&a, &b) in points.iter().zip(points.iter().cycle().skip(1)) {
            let side = if a[1] <= b[1] { [a, b] } else { [b, a] };
            trace(&side, false).into_iter().for_each(|[x, y]| mask.set(x, y));
        }
        let rect = mask.rect;
        for y in (rect.y..rect.bottom() as i32).filter(|_| filled) {
            let sides = points.iter().zip(points.iter().cycle().skip(1));
            // Где строка пересекает стороны: дробью (числитель, знаменатель), без округления.
            let mut crossings: Vec<(i64, i64)> = sides
                .map(|(a, b)| if a[1] <= b[1] { (a, b) } else { (b, a) })
                .filter(|(top, bottom)| top[1] <= y && y < bottom[1])
                .map(|(top, bottom)| {
                    let height = i64::from(bottom[1] - top[1]);
                    (i64::from(top[0]) * height + i64::from(y - top[1]) * i64::from(bottom[0] - top[0]), height)
                })
                .collect();
            crossings.sort_by(|a, b| (a.0 * b.1).cmp(&(b.0 * a.1)));
            for pair in crossings.as_chunks::<2>().0 {
                let from = -(-pair[0].0).div_euclid(pair[0].1);
                let to = pair[1].0.div_euclid(pair[1].1);
                for x in from.max(i64::from(rect.x))..=to.min(rect.right() - 1) {
                    mask.set(x as i32, y);
                }
            }
        }
        mask.or_none()
    }

    /// Эллипс, вписанный в прямоугольник `shape`, залитый или контуром. Целочисленный алгоритм Брезенхэма для эллипса.
    pub fn ellipse(shape: Rect, filled: bool, clip: Rect) -> Option<Mask> {
        let mut mask = Mask::empty(shape.intersect(&clip)?);
        let (a, b) = (i64::from(shape.width) - 1, i64::from(shape.height) - 1);
        let odd = b & 1;
        let (mut x0, mut x1) = (i64::from(shape.x), i64::from(shape.x) + a);
        let mut y0 = i64::from(shape.y) + (b + 1) / 2;
        let mut y1 = y0 - odd;
        let (mut dx, mut dy) = (4 * (1 - a) * b * b, 4 * (odd + 1) * a * a);
        let mut error = dx + dy + odd * a * a;
        let (step_y, step_x) = (8 * a * a, 8 * b * b);
        let mut row = |x0: i64, x1: i64, y: i64| {
            if filled {
                (x0.max(i64::from(clip.x))..=x1.min(clip.right() - 1)).for_each(|x| mask.set(x as i32, y as i32));
            } else {
                mask.set(x0 as i32, y as i32);
                mask.set(x1 as i32, y as i32);
            }
        };
        while x0 <= x1 {
            row(x0, x1, y0);
            row(x0, x1, y1);
            let doubled = 2 * error;
            if doubled <= dy {
                y0 += 1;
                y1 -= 1;
                dy += step_y;
                error += dy;
            }
            if doubled >= dx || 2 * error > dy {
                x0 += 1;
                x1 -= 1;
                dx += step_x;
                error += dx;
            }
        }
        // Очень узкий эллипс кончается раньше своей высоты: дорисовываем верх и низ.
        while y0 - y1 <= b {
            row(x0 - 1, x1 + 1, y0);
            row(x0 - 1, x1 + 1, y1);
            y0 += 1;
            y1 -= 1;
        }
        mask.or_none()
    }

    /// Место одинаковых пикселей вокруг точки: вверх, вниз, влево и вправо, без углов. `same` говорит, подходит ли пиксель.
    pub fn flood(rect: Rect, start: [i32; 2], same: impl Fn(i32, i32) -> bool) -> Mask {
        let mut mask = Mask::empty(rect);
        let mut waiting = vec![start];
        while let Some([x, y]) = waiting.pop() {
            if rect.contains(&Rect::new(x, y, 1, 1)) && !mask.covers(x, y) && same(x, y) {
                mask.set(x, y);
                waiting.extend([[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]);
            }
        }
        mask
    }

    /// Вместе с отражениями по осям. Ось это сумма координат двух зеркальных пикселей.
    pub fn mirrored(self, (x, y): (Option<i32>, Option<i32>), canvas: Rect) -> Mask {
        let flip = |mask: Mask, turn: &dyn Fn(i32, i32) -> [i32; 2]| {
            let rect = mask.rect;
            let [ax, ay] = turn(rect.x, rect.y);
            let [bx, by] = turn(rect.right() as i32 - 1, rect.bottom() as i32 - 1);
            let other = Rect::new(ax.min(bx), ay.min(by), rect.width, rect.height);
            Mask::new(rect.union(&other), |x, y| {
                let [fx, fy] = turn(x, y);
                mask.covers(x, y) || mask.covers(fx, fy)
            })
        };
        let mask = x.map_or_else(|| self.clone(), |sum| flip(self.clone(), &|x, y| [sum - x, y]));
        let mask = match y {
            Some(sum) => flip(mask, &|x, y| [x, sum - y]),
            None => mask,
        };
        match mask.rect.intersect(&canvas) {
            Some(rect) if rect != mask.rect => Mask::new(rect, |x, y| mask.covers(x, y)),
            Some(_) => mask,
            None => Mask::empty(Rect::new(0, 0, 1, 1)),
        }
    }

    /// Шире на `by` пикселей во все стороны, при отрицательном уже. Края холста не сужают выделение, которое до них дошло.
    pub fn grown(&self, by: i32) -> Mask {
        let (steps, target) = (by.unsigned_abs(), by > 0);
        let mut mask = self.clone();
        for _ in 0..steps {
            let near = |x: i32, y: i32| self.rect.contains(&Rect::new(x, y, 1, 1)) && mask.covers(x, y) == target;
            let next = Mask::new(self.rect, |x, y| {
                let changes = near(x - 1, y) || near(x + 1, y) || near(x, y - 1) || near(x, y + 1);
                if changes { target } else { mask.covers(x, y) }
            });
            mask = next;
        }
        mask
    }

    /// Отрезки `[x, y, длина]` строками сверху вниз.
    pub fn runs(&self) -> Vec<[i32; 3]> {
        let mut runs: Vec<[i32; 3]> = Vec::new();
        for (x, y) in cells(self.rect).filter(|&(x, y)| self.covers(x, y)) {
            match runs.last_mut() {
                Some(run) if run[1] == y && run[0] + run[2] == x => run[2] += 1,
                _ => runs.push([x, y, 1]),
            }
        }
        runs
    }

    /// Прямоугольник, залитый или контуром в один пиксель. None, если на холст `clip` ничего не попало.
    pub fn rectangle(shape: Rect, filled: bool, clip: Rect) -> Option<Mask> {
        let mut mask = Mask::empty(shape.intersect(&clip)?);
        let rect = mask.rect;
        for (bit, (x, y)) in mask.bits.iter_mut().zip(cells(rect)) {
            let edge = x == shape.x || y == shape.y || i64::from(x) + 1 == shape.right() || i64::from(y) + 1 == shape.bottom();
            *bit = filled || edge;
        }
        mask.or_none()
    }

    fn empty(rect: Rect) -> Mask {
        Mask { rect, bits: vec![false; rect.area() as usize] }
    }

    fn or_none(self) -> Option<Mask> {
        self.bits.contains(&true).then_some(self)
    }

    /// Закрывает пиксель. Что не попало в `rect`, пропускается.
    fn set(&mut self, x: i32, y: i32) {
        if self.rect.contains(&Rect::new(x, y, 1, 1)) {
            let at = self.offset(x, y);
            self.bits[at] = true;
        }
    }

    fn offset(&self, x: i32, y: i32) -> usize {
        (y - self.rect.y) as usize * self.rect.width as usize + (x - self.rect.x) as usize
    }
}

/// Чем проводят ломаную.
#[derive(Clone, Copy, Debug)]
pub struct Line {
    pub size: u32,
    pub brush: Brush,
    /// Убирать лишние угловые пиксели. Действует на линию в один пиксель.
    pub pixel_perfect: bool,
}

/// Пиксели ломаной по порядку, без повторов подряд.
fn trace(points: &[[i32; 2]], closed: bool) -> Vec<[i32; 2]> {
    let mut trace: Vec<[i32; 2]> = points.first().copied().into_iter().collect();
    for pair in points.windows(2) {
        line(pair[0], pair[1], &mut trace);
    }
    if let (true, Some(&first), Some(&last)) = (closed, points.first(), points.last()) {
        line(last, first, &mut trace);
    }
    trace
}

/// Отрезок по алгоритму Брезенхэма: дописывает все пиксели после первого.
fn line([mut x, mut y]: [i32; 2], [to_x, to_y]: [i32; 2], out: &mut Vec<[i32; 2]>) {
    let (dx, dy) = ((to_x - x).abs(), -(to_y - y).abs());
    let (step_x, step_y) = ((to_x - x).signum(), (to_y - y).signum());
    let mut error = dx + dy;
    while (x, y) != (to_x, to_y) {
        let doubled = 2 * error;
        if doubled >= dy {
            error += dy;
            x += step_x;
        }
        if doubled <= dx {
            error += dx;
            y += step_y;
        }
        out.push([x, y]);
    }
}

/// Убирает угловые пиксели: если соседи по линии и так касаются углами, средний лишний.
fn without_corners(trace: Vec<[i32; 2]>) -> Vec<[i32; 2]> {
    let mut out: Vec<[i32; 2]> = Vec::with_capacity(trace.len());
    for (i, &at) in trace.iter().enumerate() {
        let corner = out.last().zip(trace.get(i + 1)).is_some_and(|(before, after)| {
            let touches = |other: &[i32; 2]| at[0].abs_diff(other[0]) + at[1].abs_diff(other[1]) == 1;
            touches(before) && touches(after) && before[0].abs_diff(after[0]) == 1 && before[1].abs_diff(after[1]) == 1
        });
        if !corner {
            out.push(at);
        }
    }
    out
}

/// Пиксели кисти от её левого верхнего угла.
fn brush_cells(brush: Brush, size: u32) -> Vec<[i32; 2]> {
    let square = Rect::new(0, 0, size, size);
    let round = if brush == Brush::Round { Mask::ellipse(square, true, square) } else { None };
    cells(square).filter(|&(x, y)| round.as_ref().is_none_or(|mask| mask.covers(x, y))).map(|(x, y)| [x, y]).collect()
}

/// Сколько пикселей обойдёт растеризация ломаной: по этому числу пакет ограничивают по времени.
pub fn path_length(points: &[[i32; 2]], closed: bool) -> u64 {
    let length = |a: &[i32; 2], b: &[i32; 2]| u64::from(a[0].abs_diff(b[0]).max(a[1].abs_diff(b[1]))) + 1;
    let closing = match (closed, points.first(), points.last()) {
        (true, Some(first), Some(last)) => length(first, last),
        _ => 0,
    };
    points.windows(2).map(|pair| length(&pair[0], &pair[1])).sum::<u64>() + closing + 1
}

/// Все пиксели прямоугольника строками сверху вниз.
pub fn cells(rect: Rect) -> impl Iterator<Item = (i32, i32)> {
    (0..rect.height as i32).flat_map(move |y| (0..rect.width as i32).map(move |x| (rect.x + x, rect.y + y)))
}

#[cfg(test)]
mod tests {
    use super::*;

    const CANVAS: Rect = Rect { x: 0, y: 0, width: 6, height: 4 };
    const THIN: Line = Line { size: 1, brush: Brush::Square, pixel_perfect: false };

    fn draw(mask: Option<Mask>) -> Vec<String> {
        let covers = |x, y| mask.as_ref().is_some_and(|m| m.covers(x, y));
        (0..4).map(|y| (0..6).map(|x| if covers(x, y) { '#' } else { '.' }).collect()).collect()
    }

    #[test]
    fn lines() {
        assert_eq!(draw(Mask::path(&[[0, 0], [5, 3]], false, THIN, CANVAS)), ["#.....", ".##...", "...##.", ".....#"]);
        assert_eq!(draw(Mask::path(&[[2, 1]], false, THIN, CANVAS)), ["......", "..#...", "......", "......"]);
        assert_eq!(draw(Mask::path(&[[0, 0], [3, 0], [3, 3]], false, THIN, CANVAS)), ["####..", "...#..", "...#..", "...#.."]);
        assert_eq!(draw(Mask::path(&[[0, 0], [3, 0], [3, 3]], true, THIN, CANVAS)), ["####..", ".#.#..", "..##..", "...#.."]);
    }

    #[test]
    fn rectangles() {
        assert_eq!(draw(Mask::rectangle(Rect::new(1, 0, 4, 3), false, CANVAS)), [".####.", ".#..#.", ".####.", "......"]);
        assert_eq!(draw(Mask::rectangle(Rect::new(4, 2, 9, 9), true, CANVAS)), ["......", "......", "....##", "....##"]);
        assert_eq!(draw(Mask::rectangle(Rect::new(-1, -1, 4, 4), false, CANVAS)), ["..#...", "..#...", "###...", "......"], "обрезан холстом");
    }

    #[test]
    fn brushes() {
        let line = |size, brush| Line { size, brush, ..THIN };
        assert_eq!(draw(Mask::path(&[[2, 1], [3, 1]], false, line(2, Brush::Square), CANVAS)), [".###..", ".###..", "......", "......"]);
        assert_eq!(draw(Mask::path(&[[2, 1]], false, line(3, Brush::Round), CANVAS)), ["..#...", ".###..", "..#...", "......"]);
        assert_eq!(draw(Mask::path(&[[7, 1]], false, line(4, Brush::Square), CANVAS)), [".....#", ".....#", ".....#", "......"], "кисть зашла краем");
        let perfect = Line { pixel_perfect: true, ..THIN };
        assert_eq!(draw(Mask::path(&[[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], false, perfect, CANVAS)), ["#.....", ".#....", "..#...", "......"]);
        assert_eq!(draw(Mask::path(&[[0, 0], [2, 0], [2, 2]], false, perfect, CANVAS)), ["##....", "..#...", "..#...", "......"]);
    }

    #[test]
    fn ellipses() {
        assert_eq!(draw(Mask::ellipse(Rect::new(0, 0, 6, 4), false, CANVAS)), [".####.", "#....#", "#....#", ".####."]);
        assert_eq!(draw(Mask::ellipse(Rect::new(1, 0, 5, 4), true, CANVAS)), ["..###.", ".#####", ".#####", "..###."]);
        assert_eq!(draw(Mask::ellipse(Rect::new(2, 0, 1, 4), true, CANVAS)), ["..#...", "..#...", "..#...", "..#..."]);
        assert_eq!(draw(Mask::ellipse(Rect::new(2, 1, 1, 1), false, CANVAS)), ["......", "..#...", "......", "......"]);
        for (w, h) in [(1, 9), (2, 2), (2, 31), (3, 3), (31, 2), (30, 17), (17, 30), (8, 8)] {
            let clip = Rect::new(0, 0, 40, 40);
            for filled in [false, true] {
                let mask = Mask::ellipse(Rect::new(3, 5, w, h), filled, clip).unwrap();
                let at = |x: i32, y: i32| mask.covers(3 + x, 5 + y);
                for (x, y) in cells(Rect::new(0, 0, w, h)) {
                    assert!(at(x, y) == at(w as i32 - 1 - x, y) && at(x, y) == at(x, h as i32 - 1 - y), "{w}×{h} не симметричен");
                }
                assert!((0..h as i32).all(|y| (0..w as i32).any(|x| at(x, y))), "{w}×{h}: пустая строка");
                assert!((0..w as i32).all(|x| (0..h as i32).any(|y| at(x, y))), "{w}×{h}: пустой столбец");
            }
        }
    }

    #[test]
    fn polygons() {
        let house = [[0, 3], [0, 1], [2, 0], [4, 1], [4, 3]];
        assert_eq!(draw(Mask::polygon(&house, false, CANVAS)), ["..#...", "##.##.", "#...#.", "#####."]);
        assert_eq!(draw(Mask::polygon(&house, true, CANVAS)), ["..#...", "#####.", "#####.", "#####."]);
        assert_eq!(draw(Mask::polygon(&[[-5, -5], [20, -5], [20, 20], [-5, 20]], true, CANVAS)), ["######"; 4], "больше холста");
        assert_eq!(draw(Mask::polygon(&[[2, 2]], true, CANVAS)), ["......", "......", "..#...", "......"]);
    }

    #[test]
    fn floods_grows_mirrors() {
        let wall = Mask::polygon(&[[0, 2], [2, 0]], false, CANVAS).unwrap();
        let corner = Mask::flood(CANVAS, [0, 0], |x, y| !wall.covers(x, y));
        assert_eq!(draw(Some(corner.clone())), ["##....", "#.....", "......", "......"], "через угол заливка не протекает");
        assert_eq!(draw(Some(corner.grown(1))), ["###...", "##....", "#.....", "......"]);
        assert_eq!(draw(Some(corner.grown(1).grown(-1))), draw(Some(corner.clone())));
        assert_eq!(corner.runs(), [[0, 0, 2], [0, 1, 1]]);
        assert_eq!(draw(Some(corner.clone().mirrored((Some(5), None), CANVAS))), ["##..##", "#....#", "......", "......"]);
        assert_eq!(draw(Some(corner.mirrored((Some(5), Some(3)), CANVAS))), ["##..##", "#....#", "#....#", "##..##"]);
    }

    #[test]
    fn nothing_on_canvas() {
        assert_eq!(Mask::path(&[], false, THIN, CANVAS), None);
        assert_eq!(Mask::path(&[[9, 9]], false, THIN, CANVAS), None);
        assert_eq!(Mask::path(&[[-9, 1], [1, -9]], false, THIN, CANVAS), None, "рамка задевает холст, сама линия нет");
        assert_eq!(Mask::rectangle(Rect::new(-1, -1, 9, 9), false, CANVAS), None, "контур целиком снаружи");
    }

    #[test]
    fn length_counts_work() {
        assert_eq!(path_length(&[[5, 5]], false), 1);
        assert_eq!(path_length(&[[0, 0], [9, 3]], false), 11);
        assert_eq!(path_length(&[[0, 0], [9, 3]], true), 21);
    }
}
