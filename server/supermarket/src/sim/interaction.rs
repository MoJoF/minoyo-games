//! Взаимодействие: выбор цели рядом с игроком и удержание действия.
//! Клиент: interaction/targets.js, interaction-controller.js.

use super::catalog::Product;
use super::math::{hypot, js_sort, round, sign};
use super::world::{tile, Id, SceneId, TileMap, FOOT, TILE};

/// Радиус взаимодействия — одна клетка, px.
pub const INTERACT_RADIUS: f64 = 32.0;
/// Сколько секунд видно сообщение над игроком.
const MESSAGE_SECONDS: f64 = 2.0;
/// Шаг проверки прямой видимости, px.
const SIGHT_STEP: f64 = 4.0;

#[derive(Clone, Copy)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Rect {
    fn closest(&self, px: f64, py: f64) -> (f64, f64) {
        (px.max(self.x).min(self.x + self.w), py.max(self.y).min(self.y + self.h))
    }

    pub fn distance(&self, px: f64, py: f64) -> f64 {
        let (x, y) = self.closest(px, py);
        hypot(px - x, py - y)
    }

    /// Порядок сторон при равном расстоянии: сверху, справа, снизу, слева.
    fn side(&self, px: f64, py: f64) -> f64 {
        let dx = self.x + self.w / 2.0 - px;
        let dy = self.y + self.h / 2.0 - py;
        if dx.abs() > dy.abs() {
            if dx > 0.0 { 1.0 } else { 3.0 }
        } else if dy > 0.0 {
            2.0
        } else {
            0.0
        }
    }

    /// Стены и оборудование между игроком и целью закрывают её; клетки самой цели — нет.
    fn is_visible_from(&self, map: &TileMap, px: f64, py: f64) -> bool {
        let (ex, ey) = self.closest(px, py);
        let steps = (hypot(ex - px, ey - py) / SIGHT_STEP).ceil();
        (0..=steps as i32).all(|i| {
            let t = if steps == 0.0 { 1.0 } else { f64::from(i) / steps };
            let (x, y) = (px + (ex - px) * t, py + (ey - py) * t);
            let inside = x >= self.x && x <= self.x + self.w && y >= self.y && y <= self.y + self.h;
            inside || !map.is_solid(tile((x / TILE).floor() as i32, (y / TILE).floor() as i32))
        })
    }
}

/// Место цели в сетке стеллажа; меньший приоритет — лучше.
#[derive(Clone)]
pub struct Grid {
    pub group: Id,
    pub row: i32,
    pub col: i32,
    pub priority: i32,
}

/// Что за цель: по ней обрабатывается нажатие, клиент показывает подсказку.
#[derive(Clone)]
pub enum About {
    /// Предмет на полу.
    Item(Id),
    /// Оборудование целиком: мусорка или то, с чем сейчас ничего сделать нельзя.
    Object(Id),
    Computer,
    Checkout(Id),
    Thief(Id),
    Dirt(Id),
    /// Сломанное оборудование: удерживать, чтобы починить.
    Repair(Id),
    /// Полка стеллажа; put — можно выложить, take — можно забрать.
    Slot { object: Id, index: usize, grid: Grid, put: bool, take: bool },
    /// Место складского стеллажа.
    Cell { object: Id, index: usize, grid: Grid },
    /// Свободная печь: поставить эту выпечку.
    Bake { oven: Id, product: Product, grid: Grid },
    /// Готовая печь: забрать коробку.
    Oven(Id),
    /// Гость кафе ждёт заказ.
    Guest(Id),
    /// Ссора в очереди: помирить.
    Quarrel,
}

#[derive(Clone)]
pub struct Target {
    pub id: String,
    pub scene: SceneId,
    pub rect: Rect,
    pub hold_seconds: f64,
    /// Почему цель недоступна; None — доступна.
    pub refusal: Option<&'static str>,
    pub about: About,
}

impl Target {
    pub fn is_available(&self) -> bool {
        self.refusal.is_none()
    }

    /// Подбор предмета с пола (иначе — действие).
    pub fn is_pickup(&self) -> bool {
        matches!(self.about, About::Item(_))
    }

    fn grid(&self) -> Option<&Grid> {
        match &self.about {
            About::Slot { grid, .. } | About::Cell { grid, .. } | About::Bake { grid, .. } => Some(grid),
            _ => None,
        }
    }

    fn is_in_group(&self, group: &Id) -> bool {
        self.grid().is_some_and(|g| g.group == *group)
    }
}

/// Цели в радиусе, лучшая — первой. Недоступная попадает в список, только если доступных нет, и только одна.
fn find_targets(px: f64, py: f64, map: &TileMap, targets: Vec<Target>) -> Vec<Target> {
    struct Found {
        target: Target,
        distance: f64,
        side: f64,
    }
    let mut found: Vec<Found> = targets
        .into_iter()
        .filter_map(|target| {
            let distance = target.rect.distance(px, py);
            let near = distance <= INTERACT_RADIUS && target.rect.is_visible_from(map, px, py);
            near.then(|| Found { side: target.rect.side(px, py), distance, target })
        })
        .collect();
    let any_available = found.iter().any(|f| f.target.is_available());
    if any_available {
        found.retain(|f| f.target.is_available());
    }
    js_sort(&mut found, |a, b| {
        // Расстояние — до сотой пикселя, затем действия раньше подбора, затем сторона, затем ID.
        let by_distance = round((a.distance - b.distance) * 100.0);
        let by_kind = f64::from(i32::from(a.target.is_pickup()) - i32::from(b.target.is_pickup()));
        let by_id = if a.target.id < b.target.id { -1.0 } else { 1.0 };
        [by_distance, by_kind, a.side - b.side].into_iter().find(|v| *v != 0.0).unwrap_or(by_id)
    });
    if !any_available {
        found.truncate(1);
    }
    found.into_iter().map(|f| f.target).collect()
}

/// Нажатия игрока, которые относятся к выбору и действию.
#[derive(Clone, Default)]
pub struct Press {
    pub pressed: bool,
    pub held: bool,
    pub switch_dir: f64,
    pub nav: (f64, f64),
    pub point_id: Option<String>,
    pub point_click: bool,
}

#[derive(Default)]
pub struct Interaction {
    pub scene: Option<SceneId>,
    pub candidates: Vec<Target>,
    pub selected: Option<Target>,
    /// Удерживаемое действие и его прогресс 0..1.
    pub hold: Option<(Target, f64)>,
    pub message: Option<(&'static str, f64)>,
    pub require_release: bool,
}

impl Interaction {
    pub fn is_holding(&self) -> bool {
        self.hold.is_some()
    }

    pub fn show_message(&mut self, text: &'static str) {
        self.message = Some((text, MESSAGE_SECONDS));
    }

    /// Доступная выбранная цель: только для неё видны подсказка и рамка.
    pub fn hint(&self) -> Option<&Target> {
        self.selected.as_ref().filter(|t| t.is_available())
    }

    /// Шаг: (x, y) — точка у ног игрока. Возвращает цель, с которой совершено действие.
    pub fn update(&mut self, dt: f64, (x, y): (f64, f64), is_moving: bool, scene: (SceneId, &TileMap), targets: Vec<Target>, press: &Press) -> Option<Target> {
        let (scene_id, map) = scene;
        // Смена сцены сбрасывает выбор и прерывает действие.
        if self.scene != Some(scene_id) {
            self.scene = Some(scene_id);
            self.selected = None;
            self.hold = None;
        }
        if let Some((_, remaining)) = &mut self.message {
            *remaining -= dt;
            if *remaining <= 0.0 {
                self.message = None;
            }
        }
        self.candidates = find_targets(x, y - FOOT / 2.0, map, targets);
        if self.hold.is_some() {
            return self.update_hold(dt, press.held);
        }
        if !press.held {
            self.require_release = false;
        }
        let switched = self.update_selection(is_moving, press.switch_dir, press.nav);
        // Мышь или касание указали на цель: выбрать её; клик — то же, что нажатие.
        let pointed = press.point_id.as_ref().and_then(|id| self.candidates.iter().find(|t| t.id == *id));
        let clicked = pointed.is_some() && press.point_click;
        if let Some(target) = pointed {
            self.selected = Some(target.clone());
        }
        // Одновременное переключение и нажатие не действуют.
        if (press.pressed || clicked) && !self.require_release && !switched {
            return self.press();
        }
        None
    }

    fn update_selection(&mut self, is_moving: bool, switch_dir: f64, (nx, ny): (f64, f64)) -> bool {
        let current = self.selected.as_ref().and_then(|s| self.candidates.iter().position(|t| t.id == s.id));
        let Some(current) = current.filter(|_| !is_moving) else {
            // Цель исчезла или игрок идёт — ближайшая.
            self.selected = preferred(&self.candidates).cloned();
            return false;
        };
        let current = &self.candidates[current];
        let next = if self.candidates.len() < 2 {
            None
        } else if nx != 0.0 || ny != 0.0 {
            // Крестовина: полка или столбец стеллажа, за краем — следующая цель за его пределами.
            grid_step(&self.candidates, current, nx, ny)
                .or_else(|| cycle(&self.candidates, current, if nx != 0.0 { nx } else { ny }, true))
        } else if switch_dir != 0.0 {
            cycle(&self.candidates, current, switch_dir, false)
        } else {
            None
        };
        let switched = next.is_some();
        // Объект мог измениться: даже без переключения берётся свежая цель.
        self.selected = Some(next.unwrap_or(current).clone());
        switched
    }

    fn press(&mut self) -> Option<Target> {
        let target = self.selected.as_ref()?;
        if let Some(refusal) = target.refusal {
            self.show_message(refusal);
            return None;
        }
        if target.hold_seconds > 0.0 {
            self.hold = Some((target.clone(), 0.0));
            return None;
        }
        Some(target.clone())
    }

    fn update_hold(&mut self, dt: f64, held: bool) -> Option<Target> {
        let (target, progress) = self.hold.as_mut()?;
        // Отпустил кнопку или потерял цель — прогресс сброшен.
        if !held || !self.candidates.iter().any(|t| t.id == target.id && t.is_available()) {
            self.hold = None;
            return None;
        }
        *progress += dt / target.hold_seconds;
        if *progress < 1.0 {
            return None;
        }
        self.require_release = true;
        self.hold.take().map(|(target, _)| target)
    }
}

/// Первый выбор: ближайшая цель; если это место стеллажа — лучшее место того же стеллажа.
fn preferred(candidates: &[Target]) -> Option<&Target> {
    let first = candidates.first()?;
    let Some(grid) = first.grid() else { return Some(first) };
    let priority = |t: &Target| t.grid().map_or(0, |g| g.priority);
    let best = candidates.iter().filter(|t| t.is_in_group(&grid.group)).min_by_key(|t| priority(t));
    best.or(Some(first))
}

/// Порядок перебора: места одного стеллажа — подряд, по столбцам сверху вниз.
fn cycle_order(candidates: &[Target]) -> Vec<&Target> {
    let mut order: Vec<&Target> = Vec::with_capacity(candidates.len());
    let mut seen: Vec<&Id> = Vec::new();
    for target in candidates {
        let Some(grid) = target.grid() else {
            order.push(target);
            continue;
        };
        if seen.contains(&&grid.group) {
            continue;
        }
        seen.push(&grid.group);
        let mut mates: Vec<&Target> = candidates.iter().filter(|t| t.is_in_group(&grid.group)).collect();
        mates.sort_by_key(|t| t.grid().map(|g| (g.col, g.row)));
        order.extend(mates);
    }
    order
}

/// Шаг по сетке стеллажа; None — в этом направлении мест нет.
fn grid_step<'a>(candidates: &'a [Target], current: &Target, nx: f64, ny: f64) -> Option<&'a Target> {
    let from = current.grid()?;
    let mut best: Option<(&Target, i32)> = None;
    for target in candidates.iter().filter(|t| t.id != current.id && t.is_in_group(&from.group)) {
        let Some(to) = target.grid() else { continue };
        let (dr, dc) = (to.row - from.row, to.col - from.col);
        let cost = if ny != 0.0 {
            if dc != 0 || sign(f64::from(dr)) != sign(ny) {
                continue;
            }
            dr.abs()
        } else {
            if sign(f64::from(dc)) != sign(nx) {
                continue;
            }
            dc.abs() * 10 + dr.abs()
        };
        if best.is_none_or(|(_, known)| cost < known) {
            best = Some((target, cost));
        }
    }
    best.map(|(target, _)| target)
}

/// Следующая цель по кругу; leave_group — сразу за пределами текущего стеллажа. None — цель та же.
fn cycle<'a>(candidates: &'a [Target], current: &Target, dir: f64, leave_group: bool) -> Option<&'a Target> {
    let order = cycle_order(candidates);
    let n = order.len();
    let step = if dir > 0.0 { 1 } else { n - 1 };
    let start = order.iter().position(|t| t.id == current.id)?;
    let group = current.grid().map(|g| &g.group).filter(|_| leave_group);
    let next = (1..=n).map(|i| order[(start + i * step) % n]).find(|t| group.is_none_or(|g| !t.is_in_group(g)))?;
    (next.id != current.id).then_some(next)
}
