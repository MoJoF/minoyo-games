//! Рельеф симметричен при повороте на 180°. Строка идёт по рядам с севера.
const N: usize = 48;

/// Ставит парные пятна и оставляет проход между площадями замков.
pub fn generate(seed: u32) -> String {
    let mut cells = [b'g'; N * N];
    let mut s = seed;
    let mut roll = |limit: usize| {
        s = s.wrapping_mul(1664525).wrapping_add(1013904223);
        (s >> 8) as usize % limit
    };
    let mut put = |x: usize, y: usize, v: u8| {
        let i = y * N + x;
        cells[i] = v;
        cells[N * N - 1 - i] = v;
    };
    for kind in b"wwwwwfffffffffffssssaaaa" {
        let (cx, cy) = (roll(24), roll(48));
        let r = if *kind == b's' { 2 } else { 3 + roll(3) };
        for y in cy.saturating_sub(r)..=(cy + r).min(47) {
            for x in cx.saturating_sub(r)..=(cx + r).min(47) {
                if x.abs_diff(cx).pow(2) + y.abs_diff(cy).pow(2) <= r * r - roll(r + 1) {
                    put(x, y, *kind);
                }
            }
        }
    }
    for y in 17usize..=31 {
        for x in 1usize..=15 {
            let kind = match (x, y) {
                (4..=6, 23..=25) => b'c',
                (2..=4, 18..=21) => b'f',
                (10..=13, 18..=20) => b's',
                (4..=8, 28..=30) => b'a',
                _ => b'g',
            };
            put(x, y, kind);
        }
    }
    for y in 17..=21 {
        for x in 20..=22 {
            put(x, y, b's');
        }
    }
    for x in 8..24 {
        put(x, 23, b'r');
        put(x, 24, b'r');
    }
    String::from_utf8(cells.to_vec()).expect("ASCII")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn mirrored_reachable_starts() {
        for seed in 0..100 {
            let map = generate(seed);
            assert_eq!(map, generate(seed));
            let bytes = map.as_bytes();
            assert_eq!(bytes.len(), 2304);
            assert!(bytes.iter().eq(bytes.iter().rev()));
            let mut seen = [false; 2304];
            let mut stack = vec![24 * N + 8];
            let mut near = Vec::new();
            while let Some(i) = stack.pop() {
                if seen[i] {
                    continue;
                }
                seen[i] = true;
                for j in [i.wrapping_sub(1), i + 1, i.wrapping_sub(N), i + N] {
                    if j >= 2304 || (j % N).abs_diff(i % N) > 1 {
                        continue;
                    }
                    if b"gar".contains(&bytes[j]) {
                        stack.push(j);
                    }
                    near.push(bytes[j]);
                }
            }
            assert!(seen[23 * N + 39]);
            assert!(b"fsa".iter().all(|v| near.contains(v)));
        }
        assert_ne!(generate(1), generate(2));
    }
}
