//! Ходьба: игрок со столкновениями и NPC по клеткам (A*).
//! Клиент: player/player.js, world/collision.js, npc/walker.js, customers/pathfinding.js.

use std::cmp::Ordering;
use std::collections::{BinaryHeap, HashMap, VecDeque};

use super::math::hypot;
use super::street::{self, Solid, Street};
use super::world::{stand_point, tile, tile_of, Id, Kind, Scene, SceneId, Tile, TileMap, FOOT, TILE};

/// Скорость игрока, px/с.
pub const PLAYER_SPEED: f64 = 96.0;
const FOOT_WIDTH: f64 = 24.0;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Dir {
    Up,
    #[default]
    Down,
    Left,
    Right,
}

impl Dir {
    pub fn id(self) -> &'static str {
        match self {
            Dir::Up => "up",
            Dir::Down => "down",
            Dir::Left => "left",
            Dir::Right => "right",
        }
    }
    pub fn parse(id: &str) -> Option<Dir> {
        [Dir::Up, Dir::Down, Dir::Left, Dir::Right].into_iter().find(|d| d.id() == id)
    }
    /// Взгляд по вектору движения: побеждает длинная ось, при равенстве — горизонталь.
    pub fn facing(x: f64, y: f64, previous: Dir) -> Dir {
        if x == 0.0 && y == 0.0 {
            previous
        } else if x.abs() >= y.abs() {
            if x > 0.0 { Dir::Right } else { Dir::Left }
        } else if y > 0.0 {
            Dir::Down
        } else {
            Dir::Up
        }
    }
}

// ---------- игрок ----------

pub struct Player {
    pub scene: SceneId,
    /// Точка у ног, по центру спрайта.
    pub x: f64,
    pub y: f64,
    pub dir: Dir,
    pub is_moving: bool,
    pub walk_distance: f64,
    /// Какие вещи на улице видит игрок: только они и мешают пройти.
    pub street: Street,
}

impl Player {
    pub fn at(scene: SceneId, t: Tile) -> Player {
        let (x, y) = stand_point(t);
        Player { scene, x, y, dir: Dir::Down, is_moving: false, walk_distance: 0.0, street: Street::default() }
    }

    pub fn place(&mut self, scene: SceneId, t: Tile) {
        self.scene = scene;
        (self.x, self.y) = stand_point(t);
    }

    pub fn update(&mut self, dt: f64, (mx, my): (f64, f64), speed: f64, scenes: &[Scene], parking: bool) {
        self.is_moving = false;
        let scene = &scenes[self.scene as usize];
        let length = hypot(mx, my);
        if length > 0.0 {
            self.dir = Dir::facing(mx, my, self.dir);
            let step = speed * dt;
            let (bx, by) = (self.x - FOOT_WIDTH / 2.0, self.y - FOOT);
            let solids = if self.scene == SceneId::Hall { street::solids(&scene.map, self.street, parking) } else { Vec::new() };
            let (bx, by) = move_box(&scene.map, &solids, bx, by, (mx / length) * step, (my / length) * step);
            let (x, y) = (bx + FOOT_WIDTH / 2.0, by + FOOT);
            let travelled = hypot(x - self.x, y - self.y);
            if travelled > 1e-6 {
                self.is_moving = true;
                self.walk_distance += travelled;
            }
            (self.x, self.y) = (x, y);
        }
        let here = tile_of(self.x, self.y);
        if scene.map.kind(here) == Kind::Door {
            if let Some(door) = scene.doors.iter().find(|d| d.at == here) {
                self.place(door.to, door.spawn);
            }
        }
    }
}

const EPSILON: f64 = 1e-6;

/// Сдвигает область ног с учётом стен: оси раздельно, большие сдвиги — подшагами.
/// Вещь на улице, внутри которой игрок уже стоит, его не держит.
fn move_box(map: &TileMap, solids: &[Solid], mut x: f64, mut y: f64, dx: f64, dy: f64) -> (f64, f64) {
    let steps = (dx.abs().max(dy.abs()) / (TILE / 2.0)).ceil().max(1.0);
    let cell = |v: f64| (v / TILE).floor() as i32;
    let near: Vec<&Solid> = solids.iter().filter(|s| !s.hits(x, y, FOOT_WIDTH, FOOT)).collect();
    for _ in 0..steps as i32 {
        let (sx, sy) = (dx / steps, dy / steps);
        if sx != 0.0 {
            let to = x + sx;
            let col = if sx > 0.0 { cell(to + FOOT_WIDTH - EPSILON) } else { cell(to) };
            let hit = (cell(y)..=cell(y + FOOT - EPSILON)).any(|row| map.is_solid(tile(col, row)));
            x = match (hit, sx > 0.0) {
                (false, _) => to,
                (true, true) => f64::from(col) * TILE - FOOT_WIDTH,
                (true, false) => f64::from(col + 1) * TILE,
            };
        }
        for s in &near {
            if s.hits(x, y, FOOT_WIDTH, FOOT) {
                x = if dx > 0.0 { s.left - FOOT_WIDTH } else { s.right };
            }
        }
        if sy != 0.0 {
            let to = y + sy;
            let row = if sy > 0.0 { cell(to + FOOT - EPSILON) } else { cell(to) };
            let hit = (cell(x)..=cell(x + FOOT_WIDTH - EPSILON)).any(|col| map.is_solid(tile(col, row)));
            y = match (hit, sy > 0.0) {
                (false, _) => to,
                (true, true) => f64::from(row) * TILE - FOOT,
                (true, false) => f64::from(row + 1) * TILE,
            };
        }
        for s in &near {
            if s.hits(x, y, FOOT_WIDTH, FOOT) {
                y = if dy > 0.0 { s.top - FOOT } else { s.bottom };
            }
        }
    }
    (x, y)
}

// ---------- NPC ----------

/// Куда и зачем идёт NPC: смена маршрута — новый путь даже к тем же клеткам.
#[derive(Clone, Debug, PartialEq)]
pub struct Route {
    name: &'static str,
    id: Option<Id>,
    number: usize,
}

impl Route {
    pub fn to(name: &'static str) -> Route {
        Route { name, id: None, number: 0 }
    }
    pub fn object(name: &'static str, id: &Id) -> Route {
        Route { name, id: Some(id.clone()), number: 0 }
    }
    pub fn numbered(self, number: usize) -> Route {
        Route { number, ..self }
    }
}

#[derive(Clone)]
struct Walk {
    route: Route,
    goals: Vec<Tile>,
    path: Option<VecDeque<Tile>>,
    /// Через сколько секунд снова искать путь, если его нет.
    wait: f64,
}

/// Тело NPC: покупателя или сотрудника.
#[derive(Clone, Default)]
pub struct Body {
    pub x: f64,
    pub y: f64,
    pub dir: Dir,
    pub is_moving: bool,
    pub walk_distance: f64,
    walk: Option<Walk>,
}

/// Повторный поиск пути, если его нет, — раз в секунду.
const REPATH_SECONDS: f64 = 1.0;

impl Body {
    pub fn at(t: Tile, dir: Dir) -> Body {
        let (x, y) = stand_point(t);
        Body { x, y, dir, is_moving: false, walk_distance: 0.0, walk: None }
    }

    pub fn place(&mut self, t: Tile) {
        (self.x, self.y) = stand_point(t);
        self.walk = None;
    }

    pub fn tile(&self) -> Tile {
        tile_of(self.x, self.y)
    }

    /// Начать путь заново.
    pub fn stop(&mut self) {
        self.walk = None;
    }

    /// Шаг к одной из клеток goals; true — дошёл. Путь ищется заново, если сменилась цель,
    /// на пути появилось препятствие или пути не было.
    pub fn walk_to(&mut self, dt: f64, map: &TileMap, passable: impl Fn(Tile) -> bool, goals: &[Tile], route: Route, speed: f64) -> bool {
        let here = self.tile();
        let same = |w: &Walk| w.route == route && w.goals == goals;
        let mut walk = match self.walk.take() {
            Some(walk) if same(&walk) => walk,
            _ => Walk { route, goals: goals.to_vec(), path: None, wait: 0.0 },
        };
        if walk.path.as_ref().and_then(|p| p.front()).is_some_and(|next| !passable(*next)) {
            walk.path = None;
        }
        if walk.path.is_none() {
            walk.wait -= dt;
            if walk.wait <= 0.0 {
                // Сначала — в центр текущей клетки, потом по клеткам.
                walk.path = find_path(map, &passable, here, goals).map(|found| std::iter::once(here).chain(found).collect());
                if walk.path.is_none() {
                    walk.wait = REPATH_SECONDS;
                }
            }
        }
        let arrived = match &mut walk.path {
            Some(path) => {
                self.advance(path, speed * dt);
                path.is_empty()
            }
            None => false,
        };
        self.walk = Some(walk);
        arrived
    }

    fn advance(&mut self, path: &mut VecDeque<Tile>, mut budget: f64) {
        while budget > 0.0 {
            let Some(&next) = path.front() else { return };
            let (tx, ty) = stand_point(next);
            let (dx, dy) = (tx - self.x, ty - self.y);
            let distance = hypot(dx, dy);
            let step = if distance <= budget {
                (self.x, self.y) = (tx, ty);
                path.pop_front();
                distance
            } else {
                self.x += (dx / distance) * budget;
                self.y += (dy / distance) * budget;
                budget
            };
            budget -= step;
            if step > 0.0 {
                self.is_moving = true;
                self.walk_distance += step;
                self.dir = Dir::facing(dx, dy, self.dir);
            }
        }
    }
}

// ---------- поиск пути ----------

/// Предел просмотренных клеток.
const MAX_NODES: usize = 5000;

/// Узел A*: раньше — с меньшей оценкой, при равенстве — с большим пройденным путём, затем — добавленный раньше.
#[derive(PartialEq, Eq)]
struct Node {
    f: i32,
    g: i32,
    order: usize,
    at: Tile,
}

impl Ord for Node {
    fn cmp(&self, other: &Node) -> Ordering {
        other.f.cmp(&self.f).then(self.g.cmp(&other.g)).then(other.order.cmp(&self.order))
    }
}
impl PartialOrd for Node {
    fn partial_cmp(&self, other: &Node) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// A* по клеткам, 4 направления, к любой из целей. Путь — без стартовой клетки; None — пути нет.
fn find_path(map: &TileMap, passable: impl Fn(Tile) -> bool, start: Tile, goals: &[Tile]) -> Option<Vec<Tile>> {
    let targets: Vec<Tile> = goals.iter().copied().filter(|g| passable(*g)).collect();
    if targets.is_empty() || !map.in_bounds(start) {
        return None;
    }
    let estimate = |t: Tile| targets.iter().map(|g| g.distance(t)).min().unwrap_or(0);
    // Клетка → лучший путь до неё и откуда пришли.
    let mut best: HashMap<Tile, (i32, Tile)> = HashMap::from([(start, (0, start))]);
    let mut open = BinaryHeap::from([Node { f: estimate(start), g: 0, order: 0, at: start }]);
    let mut order = 0;
    let mut visited = 0;
    while let Some(node) = open.pop() {
        if visited >= MAX_NODES {
            return None;
        }
        if node.g > best[&node.at].0 {
            continue;
        }
        visited += 1;
        if targets.contains(&node.at) {
            let mut path = Vec::with_capacity(node.g as usize);
            let mut at = node.at;
            while at != start {
                path.push(at);
                at = best[&at].1;
            }
            path.reverse();
            return Some(path);
        }
        for side in [(0, -1), (1, 0), (0, 1), (-1, 0)] {
            let at = node.at.shift(side);
            let g = node.g + 1;
            if !passable(at) || best.get(&at).is_some_and(|(known, _)| g >= *known) {
                continue;
            }
            best.insert(at, (g, node.at));
            order += 1;
            open.push(Node { f: g + estimate(at), g, order, at });
        }
    }
    None
}
