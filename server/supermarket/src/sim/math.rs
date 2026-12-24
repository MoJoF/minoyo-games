//! Математика, как в движке JavaScript: клиент предсказывает движение тем же расчётом,
//! и расхождение даже в последнем знаке было бы лишней поправкой.

/// Math.hypot движка V8: деление на больший катет и сумма Кэхэна.
pub fn hypot(a: f64, b: f64) -> f64 {
    let (a, b) = (a.abs(), b.abs());
    let max = a.max(b);
    if max == 0.0 {
        return 0.0;
    }
    let (mut sum, mut compensation) = (0.0, 0.0);
    for v in [a, b] {
        let n = v / max;
        let summand = n * n - compensation;
        let preliminary = sum + summand;
        compensation = (preliminary - sum) - summand;
        sum = preliminary;
    }
    sum.sqrt() * max
}

/// Math.round: половина — вверх.
pub fn round(v: f64) -> f64 {
    let up = v.ceil();
    if up - 0.5 > v {
        up - 1.0
    } else {
        up
    }
}

/// Math.sign (для нуля — 0, а не 1, как у f64::signum).
pub fn sign(v: f64) -> f64 {
    if v > 0.0 {
        1.0
    } else if v < 0.0 {
        -1.0
    } else {
        0.0
    }
}

/// Сортировка, как Array.prototype.sort в V8 для коротких массивов: найти готовый отрезок, остальное — двоичными
/// вставками. Сравнение целей взаимодействия нетранзитивно (расстояния округляются), и обычная сортировка Rust
/// на таком сравнении может паниковать, а результат отличался бы от клиента.
pub fn js_sort<T>(list: &mut [T], compare: impl Fn(&T, &T) -> f64) {
    if list.len() < 2 {
        return;
    }
    let descending = compare(&list[1], &list[0]) < 0.0;
    let mut run = 2;
    while run < list.len() && (compare(&list[run], &list[run - 1]) < 0.0) == descending {
        run += 1;
    }
    if descending {
        list[..run].reverse();
    }
    for start in run..list.len() {
        let (mut left, mut right) = (0, start);
        while left < right {
            let mid = left + (right - left) / 2;
            if compare(&list[start], &list[mid]) < 0.0 {
                right = mid;
            } else {
                left = mid + 1;
            }
        }
        list[left..=start].rotate_right(1);
    }
}

/// Случайные числа 0..1. Не для секретов: токены и коды комнат берутся у системы (wire.rs).
pub struct Rng(u32);

impl Rng {
    pub fn seeded(seed: u32) -> Rng {
        Rng(seed)
    }

    pub fn from_system() -> Rng {
        let mut bytes = [0u8; 4];
        let _ = getrandom::fill(&mut bytes);
        Rng(u32::from_le_bytes(bytes))
    }

    /// mulberry32: та же формула в tests/parity/trace.mjs — на ней держится сверка с клиентом.
    pub fn unit(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6D2B_79F5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        f64::from(t ^ (t >> 14)) / 4_294_967_296.0
    }

    /// Целое 0..n (n > 0).
    pub fn below(&mut self, n: usize) -> usize {
        (self.unit() * n as f64) as usize
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rounding() {
        assert_eq!(round(2.5), 3.0);
        assert_eq!(round(-2.5), -2.0);
        assert_eq!(round(0.49999999999999994), 0.0);
        assert_eq!(sign(0.0), 0.0);
    }

    #[test]
    fn sorting() {
        let mut list = vec![5, 4, 3, 9, 1, 7, 7, 0];
        js_sort(&mut list, |a, b| f64::from(a - b));
        assert_eq!(list, [0, 1, 3, 4, 5, 7, 7, 9]);
    }
}
