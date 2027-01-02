//! Тики и команды 1v1. Номер места назначает транспорт, не присылает игрок.
use crate::{clock::Clock, terrain};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::VecDeque;

const SIZE: usize = 48;
type Cell = (u8, u8);
const START: [Cell; 2] = [(8, 24), (39, 23)];

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
struct Player {
    online: bool,
    ready: bool,
    x: u8,
    y: u8,
}
#[derive(Default, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Phase {
    #[default]
    Lobby,
    Prep,
    Play,
    Ended,
}

/// Неизменяемые поля отправляются только в полном снимке.
pub struct World {
    seed: u32,
    map: String,
    clock: Clock,
    phase: Phase,
    until: u64,
    players: [Option<Player>; 2],
    paths: [Vec<Cell>; 2],
    dirty: bool,
    phase_changed: bool,
}

impl World {
    pub fn new(seed: u32) -> Self {
        Self {
            seed,
            map: terrain::generate(seed),
            clock: Clock::default(),
            phase: Phase::Lobby,
            until: 0,
            players: [None; 2],
            paths: Default::default(),
            dirty: false,
            phase_changed: false,
        }
    }
    pub fn tick(&self) -> u64 {
        self.clock.tick()
    }
    pub fn snapshot(&self) -> Value {
        json!({"tick":self.tick(),"phase":self.phase,"until":self.until,"seed":self.seed,
            "terrain":self.map,"players":self.players,
            "resources":{"wood":80,"stone":40,"food":60,"gold":20,"population":10,"housing":16,"popularity":70}})
    }
    pub fn delta(&mut self) -> Value {
        let mut patch = json!({"tick":self.tick()});
        if std::mem::take(&mut self.dirty) {
            patch["players"] = json!(self.players);
        }
        if std::mem::take(&mut self.phase_changed) {
            patch["phase"] = json!(self.phase);
            patch["until"] = json!(self.until);
        }
        json!({"op":"delta","patch":patch})
    }
    pub fn online(&mut self, i: usize, online: bool) {
        let (x, y) = START[i];
        self.players[i]
            .get_or_insert(Player {
                online,
                ready: false,
                x,
                y,
            })
            .online = online;
        self.dirty = true;
    }
    pub fn ready(&mut self, i: usize, ready: bool) -> Result<(), &'static str> {
        if self.phase != Phase::Lobby {
            return Err("invalid");
        }
        self.players[i].as_mut().ok_or("invalid")?.ready = ready;
        self.dirty = true;
        Ok(())
    }
    pub fn order(&mut self, i: usize, x: u8, y: u8) -> Result<(), &'static str> {
        if x >= 48 || y >= 48 {
            return Err("invalid");
        }
        if self.phase != Phase::Play {
            return Err("not_started");
        }
        let goal = (x, y);
        if self.paths[1 - i].first() == Some(&goal) {
            return Err("occupied");
        }
        self.paths[i] = self.route(i, goal).ok_or("occupied")?;
        Ok(())
    }
    /// Поиск в ширину. Путь хранится от цели к началу, следующий шаг снимается с конца.
    fn route(&self, i: usize, goal: Cell) -> Option<Vec<Cell>> {
        let p = self.players[i]?;
        let start = (p.x, p.y);
        if start == goal {
            return Some(Vec::new());
        }
        let other = self.players[1 - i]?;
        let index = |(x, y): Cell| y as usize * SIZE + x as usize;
        let mut queue = VecDeque::from([start]);
        let mut parent = [None; SIZE * SIZE];
        parent[index(start)] = Some(start);
        while let Some((x, y)) = queue.pop_front() {
            for at in [
                (x.wrapping_sub(1), y),
                (x + 1, y),
                (x, y.wrapping_sub(1)),
                (x, y + 1),
            ] {
                if at.0 >= 48 || at.1 >= 48 || at == (other.x, other.y) {
                    continue;
                }
                let n = index(at);
                if parent[n].is_some() || !matches!(self.map.as_bytes()[n], b'g' | b'a' | b'r') {
                    continue;
                }
                parent[n] = Some((x, y));
                if at == goal {
                    let mut path = Vec::new();
                    let mut cell = goal;
                    while cell != start {
                        path.push(cell);
                        cell = parent[index(cell)]?;
                    }
                    return Some(path);
                }
                queue.push_back(at);
            }
        }
        None
    }
    pub fn advance(&mut self) {
        self.clock.advance();
        match self.phase {
            Phase::Lobby
                if self
                    .players
                    .iter()
                    .all(|p| p.is_some_and(|p| p.online && p.ready)) =>
            {
                self.phase = Phase::Prep;
                self.until = self.tick() + 50;
                self.phase_changed = true;
            }
            Phase::Prep if self.tick() >= self.until => {
                self.phase = Phase::Play;
                self.until = 0;
                self.phase_changed = true;
            }
            Phase::Play if self.tick().is_multiple_of(3) => {
                for i in 0..2 {
                    let Some(&next) = self.paths[i].last() else {
                        continue;
                    };
                    if self.players[1 - i].is_some_and(|p| (p.x, p.y) == next) {
                        let Some(path) = self.route(i, self.paths[i][0]) else {
                            continue;
                        };
                        self.paths[i] = path;
                    }
                    let Some((x, y)) = self.paths[i].pop() else {
                        continue;
                    };
                    if let Some(p) = self.players[i].as_mut() {
                        p.x = x;
                        p.y = y;
                    }
                    self.dirty = true;
                }
            }
            _ => {}
        }
    }
    pub fn finish(&mut self) {
        self.phase = Phase::Ended;
        self.phase_changed = true;
        self.until = 0;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preparation_targets_and_collisions() {
        let mut w = World::new(42);
        w.map = "g".repeat(SIZE * SIZE);
        w.map.replace_range(10..11, "f");
        w.online(0, true);
        w.online(1, true);
        w.ready(0, true).unwrap();
        w.ready(1, true).unwrap();
        w.advance();
        assert_eq!(w.until, 51);
        for _ in 0..49 {
            w.advance()
        }
        assert_eq!(w.order(0, 0, 1), Err("not_started"));
        w.advance();
        assert_eq!(w.order(0, 10, 0), Err("occupied"));
        assert_eq!(w.order(0, 48, 2), Err("invalid"));
        assert_eq!(w.order(1, 8, 24), Err("occupied"));
        w.order(0, 24, 24).unwrap();
        assert_eq!(w.order(1, 24, 24), Err("occupied"));
        w.order(1, 5, 24).unwrap();
        for _ in 0..135 {
            w.advance();
            let [Some(a), Some(b)] = w.players else {
                panic!()
            };
            assert_ne!((a.x, a.y), (b.x, b.y));
        }
        assert!(w.paths.iter().all(Vec::is_empty));
        let delta = w.delta();
        assert!(delta["patch"].get("terrain").is_none());
        assert_eq!(delta["patch"]["players"][1]["x"], 5);
        assert_eq!(w.delta()["patch"], json!({"tick":w.tick()}));
    }
}
