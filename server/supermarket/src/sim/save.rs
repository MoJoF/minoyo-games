//! Сохранение магазина: тот же формат, что в браузере. Клиент: save/save-format.js.
//!
//! Покупатели не сохраняются: взятый, но не оплаченный товар возвращается на полки, план дня продолжается.
//! Сотрудники начинают задачу заново, коробка из рук — на пол. Сохраняется только игрок Host.

use super::catalog::{can_sell_on, Equip, Product, ProductCategory, MAX_SLOT_CAPACITY};
use super::customers::{Plan, SKINS};
use super::economy::{
    Category, Day, DayRecord, DayStats, Phase, DAY_END_MINUTES, DAY_START_MINUTES, DAY_SUMMARY_SECONDS, MAX_LEVEL, MAX_PRICE_CENTS,
};
use super::events::{DayEvents, Event, Goal, GoalKind};
use super::items::{total_count, Batch, Item, ItemKind, Unit, BOX_CAPACITY};
use super::math::{round, Rng};
use super::progress::Card;
use super::regulars::{Regular, Regulars, MAX_HEARTS, REGULARS};
use super::rooms::{Baking, Room, BAKE_BATCH};
use super::staff::{Member, Role, MAX_EFFICIENCY, ROLES, START_EFFICIENCY};
use super::stars::{Stars, MAX_STARS, TUTORIAL_DONE};
use super::upgrades::Upgrade;
use super::walk::Dir;
use super::world::{tile, Dirt, Id, Object, Scene, SceneId, Slot, Tile};
use super::{DaySummary, Defeat, Game, Work};
use crate::json::J;
use crate::obj;

pub const SAVE_VERSION: i64 = 1;
/// Расширений одного помещения в сохранении — не больше.
const MAX_SAVED_EXPANSIONS: i64 = super::build::MAX_EXPANSIONS;
const MAX_SHOP_NAME_LENGTH: usize = 24;
const MAX_SAFE: i64 = 9_007_199_254_740_991;
/// Координаты и клетки дальше этого — испорченные данные.
const MAX_COORDINATE: f64 = 1e6;
const MAX_REWARD_CENTS: i64 = 1_000_000_000;

// ---------- запись ----------

pub(super) fn list<T>(items: impl IntoIterator<Item = T>, encode: impl Fn(T) -> J) -> J {
    J::Arr(items.into_iter().map(encode).collect())
}

pub(super) fn tile_json(t: Tile) -> J {
    obj! { "col" => t.col, "row" => t.row }
}

fn batches_json(batches: &[Batch]) -> J {
    list(batches, |b| obj! { "count" => b.count, "unitCostCents" => b.unit_cost })
}

pub(super) fn units_json(units: &[Unit]) -> J {
    list(units, |u| obj! { "productId" => u.product.id(), "unitCostCents" => u.unit_cost })
}

pub(super) fn item_json(item: &Item) -> J {
    item_at(item, item.x, item.y)
}

fn item_at(item: &Item, x: f64, y: f64) -> J {
    let mut json = match &item.kind {
        ItemKind::Box { product, count, batches } => obj! {
            "id" => &item.id,
            "kind" => "box",
            "productId" => product.map(Product::id),
            "count" => *count,
            "batches" => batches_json(batches),
        },
        ItemKind::Goods { product, unit_cost } => obj! {
            "id" => &item.id,
            "kind" => "goods",
            "productId" => product.id(),
            "unitCostCents" => *unit_cost,
        },
        ItemKind::Mop => obj! { "id" => &item.id, "kind" => "mop" },
    };
    json.push("x", x);
    json.push("y", y);
    json.push("order", item.order);
    json
}

/// `seconds` — как записать время без ремонта и в печи: точно в сохранении, до сотых в сети.
pub(super) fn object_json(o: &Object, seconds: impl Fn(f64) -> f64) -> J {
    let mut json = obj! { "id" => &o.id, "type" => o.equip.id(), "col" => o.col, "row" => o.row };
    if let Some(at) = o.wall_contact {
        json.push("wallContactAt", tile_json(at));
    }
    if !o.slots.is_empty() {
        let slot = |s: &Slot| {
            obj! {
                "productId" => s.product.map(Product::id),
                "assignedProductId" => s.assigned.map(Product::id),
                "count" => s.count,
                "batches" => batches_json(&s.batches),
            }
        };
        json.push("slots", list(&o.slots, slot));
    }
    if !o.cells.is_empty() {
        json.push("cells", list(&o.cells, |c| c.as_ref().map(item_json).into()));
    }
    if let Some(b) = &o.baking {
        json.push("baking", obj! { "productId" => b.product.id(), "unitCostCents" => b.unit_cost, "left" => seconds(b.left) });
    }
    if let Some(item) = &o.ready {
        json.push("ready", item_json(item));
    }
    if let Some(at) = o.break_at {
        json.push("breakAt", at);
    }
    if let Some(broken) = o.broken {
        json.push("broken", seconds(broken));
    }
    json
}

pub(super) fn dirt_json(d: &Dirt) -> J {
    obj! { "id" => &d.id, "col" => d.at.col, "row" => d.at.row }
}

/// Внешность: первая половина персонажей — мужские, вторая — женские.
pub(super) fn skin_json(skin: usize) -> J {
    obj! { "sheet" => if skin < SKINS / 2 { "male" } else { "female" }, "index" => skin % (SKINS / 2) }
}

fn day_stats_json(s: &DayStats) -> J {
    obj! {
        "revenueCents" => s.revenue,
        "incomeCents" => s.income,
        "expenses" => list(&s.expenses, |e| obj! { "category" => e.0.id(), "label" => e.0.label(), "cents" => e.1 }),
        "expensesCents" => s.expenses_total(),
        "profitCents" => s.profit(),
        "unitsSold" => s.units_sold,
    }
}

pub(super) fn upgrades_json(steps: &[i64]) -> J {
    J::Obj(Upgrade::all().zip(steps).map(|(u, n)| (u.id().into(), (*n).into())).collect())
}

pub(super) fn events_json(events: &DayEvents) -> J {
    let today = events.today.as_ref().map(|event| match event {
        Event::Rush { from } => obj! { "type" => "rush", "from" => *from },
        Event::Holiday { category } => obj! { "type" => "holiday", "category" => category.id() },
        Event::Inspection { at, done } => obj! { "type" => "inspection", "at" => *at, "done" => *done },
        Event::Wholesale { product, boxes, reward, done } => obj! {
            "type" => "wholesale",
            "productId" => product.id(),
            "boxes" => *boxes,
            "rewardCents" => *reward,
            "done" => *done,
        },
        Event::Sale { category } => obj! { "type" => "sale", "category" => category.id() },
        Event::Rain => obj! { "type" => "rain" },
    });
    let Goal { kind, target, reward, done } = &events.goal;
    obj! {
        "today" => today,
        "goal" => obj! { "type" => kind.id(), "target" => *target, "rewardCents" => *reward, "done" => *done },
    }
}

pub(super) fn day_summary_json(s: &DaySummary, remaining: f64) -> J {
    let player = |(nickname, w): &(String, Work)| {
        obj! {
            "nickname" => nickname.clone(),
            "served" => w.served,
            "stocked" => w.stocked,
            "cleaned" => w.cleaned,
            "caught" => w.caught,
            "repaired" => w.repaired,
        }
    };
    obj! {
        "day" => s.day,
        "stats" => day_stats_json(&s.stats),
        "reputation" => obj! { "from" => s.reputation.0, "to" => s.reputation.1 },
        "goalDone" => s.goal_done,
        "star" => s.star,
        "players" => list(&s.players, player),
        "remaining" => remaining,
    }
}

pub(super) fn defeat_json(d: &Defeat) -> J {
    obj! { "day" => d.day, "reason" => d.reason.to_string(), "stats" => day_stats_json(&d.stats) }
}

pub(super) fn stats_json(s: &super::Stats) -> J {
    let record = |d: &DayRecord| {
        obj! {
            "day" => d.day,
            "revenueCents" => d.revenue,
            "expensesCents" => d.expenses,
            "profitCents" => d.profit,
            "unitsSold" => d.units_sold,
            "customers" => d.customers,
            "reputation" => d.reputation,
        }
    };
    obj! {
        "history" => list(&s.history, record),
        "customersServed" => s.customers_served,
        "servedToday" => s.served_today,
        "thievesCaught" => s.thieves_caught,
        "staffHired" => s.staff_hired,
        "dirtCleaned" => s.dirt_cleaned,
        "boxesTrashed" => s.boxes_trashed,
        "discountsApplied" => s.discounts_applied,
        "repaired" => s.repaired,
        "unitsSpoiled" => s.units_spoiled,
        "goalsDone" => s.goals_done,
        "coffeeSold" => s.coffee_sold,
        "baked" => s.baked,
        "cafeServed" => s.cafe_served,
        "quarrelsCalmed" => s.quarrels_calmed,
    }
}

pub(super) fn plan_json(plan: &Plan, minutes: impl Fn(f64) -> f64) -> J {
    let mut json = obj! {
        "total" => plan.total,
        "schedule" => list(&plan.schedule, |at| minutes(*at).into()),
        "spawned" => plan.spawned,
        "served" => plan.served,
        "leftEmpty" => plan.left_empty,
    };
    if let Some(factor) = plan.factor {
        json.push("factor", minutes(factor));
    }
    if let Some(max) = plan.group_max {
        json.push("groupMax", max);
    }
    json
}

pub(super) fn stars_json(stars: &Stars) -> J {
    obj! { "count" => stars.count, "cleanDays" => stars.clean_days }
}

pub(super) fn rooms_json(rooms: &[bool]) -> J {
    J::Obj(Room::all().zip(rooms).map(|(room, open)| (room.id().into(), (*open).into())).collect())
}

pub(super) fn regulars_json(regulars: &Regulars) -> J {
    list(REGULARS.iter().zip(&regulars.list), |(person, r)| {
        obj! {
            "id" => person.id,
            "visits" => r.visits,
            "hearts" => r.hearts,
            "wish" => r.wish.map(Product::id),
            "gifted" => r.gifted,
            "comesAt" => r.comes_at,
        }
    })
}

pub(super) fn slots_json(slots: &[i64]) -> J {
    J::Obj(ROLES.iter().zip(slots).map(|(r, n)| (r.id.into(), (*n).into())).collect())
}

impl Game {
    /// Данные сохранения (без контрольной суммы — её добавляет store.rs).
    pub fn serialize(&self) -> J {
        // Предметы из рук сотрудников и гостей — на пол под ними.
        let staff = self.staff.members.iter().map(|m| (m.scene, &m.carrying, m.body.x, m.body.y));
        let guests = self.sessions.iter().skip(1).map(|s| (s.player.scene, &s.carrying, s.player.x, s.player.y));
        let drops: Vec<_> = staff.chain(guests).filter_map(|(scene, item, x, y)| Some((scene, item.as_ref()?, x, y))).collect();
        let scene_json = |scene: &Scene| {
            let mut items: Vec<J> = scene.items.iter().map(item_json).collect();
            items.extend(drops.iter().filter(|d| d.0 == scene.id).map(|(_, item, x, y)| item_at(item, round(*x), round(*y))));
            obj! {
                "objects" => list(&scene.objects, |o| object_json(o, |v| v)),
                "items" => items,
                "itemOrder" => scene.item_order,
                "dirt" => list(&scene.dirt, dirt_json),
            }
        };
        let unpaid: Vec<Unit> = self.customers.list.iter().flat_map(|c| c.basket.iter().chain(&c.stolen)).cloned().collect();
        let host = &self.sessions[0];
        let member = |m: &Member| {
            obj! {
                "id" => &m.id,
                "role" => m.role.id(),
                "name" => m.name.clone(),
                "pendingRole" => m.pending_role.map(Role::id),
                "skin" => skin_json(m.skin),
                "salaryCents" => m.salary,
                "raised" => m.raised,
                "efficiency" => m.efficiency,
                "hiredDay" => m.hired_day,
                "hireSeq" => m.hire_seq,
                "sceneId" => m.scene.id(),
                "x" => m.body.x,
                "y" => m.body.y,
                "direction" => m.body.dir.id(),
            }
        };
        obj! {
            "version" => SAVE_VERSION,
            "objectIdsNext" => self.ids.next,
            "expansions" => self.expansions(),
            "expansionsBy" => self.expansions_json(),
            "scenes" => J::Obj(self.scenes.iter().map(|s| (s.id.id().into(), scene_json(s))).collect()),
            "unpaidGoods" => units_json(&unpaid),
            "player" => obj! {
                "sceneId" => host.player.scene.id(),
                "x" => host.player.x,
                "y" => host.player.y,
                "direction" => host.player.dir.id(),
                "carrying" => host.carrying.as_ref().map(item_json),
                "skin" => skin_json(host.skin),
            },
            "ledger" => obj! {
                "balanceCents" => self.ledger.balance,
                "grossRevenueCents" => self.ledger.gross_revenue,
                "unitsSoldTotal" => self.ledger.units_sold_total,
                "unitsSoldToday" => self.ledger.units_sold_today,
                "today" => self.today_json(),
            },
            "market" => list(Product::all(), |p| {
                let e = self.market.price(p);
                obj! {
                    "id" => p.id(),
                    "purchasePriceCents" => e.purchase,
                    "retailPriceCents" => e.retail,
                    "soldToday" => e.sold_today,
                    "asked" => e.asked,
                }
            }),
            "discounts" => obj! {
                "active" => self.discounts_json(),
                "cancelledToday" => list(&self.discounts.cancelled_today, |p| p.id().into()),
            },
            "progression" => obj! {
                "level" => self.progression.level,
                "points" => self.progression.points,
                "upgrades" => upgrades_json(&self.progression.upgrades),
            },
            "events" => events_json(&self.events),
            "reputation" => obj! {
                "value" => self.rep.value,
                "hourEvents" => self.hour_events_json(),
                "checkedHour" => self.rep.checked_hour,
                "penalizedToday" => self.rep.penalized_today,
                "dayStartValue" => self.rep.day_start_value,
                "missing" => list(&self.rep.missing, |p| p.id().into()),
            },
            "day" => obj! { "day" => self.day.day, "minutes" => self.day.minutes, "phase" => self.day.phase.id() },
            "daySummary" => self.day_summary.as_ref().map(|s| day_summary_json(s, s.remaining)),
            "defeat" => self.defeat.as_ref().map(defeat_json),
            "shopName" => self.shop_name.clone(),
            "plan" => plan_json(&self.customers.plan, |v| v),
            "staff" => obj! {
                "nextId" => self.staff.next_id,
                "slots" => slots_json(&self.staff.slots),
                "members" => list(&self.staff.members, member),
            },
            "stats" => stats_json(&self.stats),
            "achievements" => list(&self.achievements, |c| c.id().into()),
            "stars" => stars_json(&self.stars),
            "rooms" => rooms_json(&self.rooms),
            "regulars" => regulars_json(&self.regulars),
            "lesson" => self.tutorial,
        }
    }

    pub(super) fn expansions_json(&self) -> J {
        let expandable = [SceneId::Hall, SceneId::Warehouse];
        J::Obj(expandable.iter().map(|s| (s.id().into(), self.expansions_by[*s as usize].into())).collect())
    }

    pub(super) fn today_json(&self) -> J {
        list(&self.ledger.today, |e| J::Arr(vec![e.0.id().into(), e.1.into()]))
    }

    pub(super) fn discounts_json(&self) -> J {
        list(&self.discounts.active, |d| J::Arr(vec![d.0.id().into(), d.1.into()]))
    }

    pub(super) fn hour_events_json(&self) -> J {
        J::Arr(if self.rep.price_event { vec!["price".into()] } else { Vec::new() })
    }
}

// ---------- чтение ----------

/// Сохранение повреждено или не подходит: загружать его нельзя.
#[derive(Debug)]
pub struct SaveError(pub String);

type Read<T> = Result<T, SaveError>;

fn fail<T>(message: impl Into<String>) -> Read<T> {
    Err(SaveError(message.into()))
}

fn check(ok: bool, message: &str) -> Read<()> {
    if ok { Ok(()) } else { fail(message) }
}

/// Поле объекта; нет поля — null.
fn at<'a>(value: &'a J, key: &str) -> &'a J {
    static NULL: J = J::Null;
    value.get(key).unwrap_or(&NULL)
}

fn text<'a>(value: &'a J, key: &str) -> &'a str {
    at(value, key).str().unwrap_or("")
}

fn count(value: &J, max: i64, message: &str) -> Read<i64> {
    value.int().filter(|n| (0..=max).contains(n)).ok_or_else(|| SaveError(message.to_owned()))
}

/// Необязательный счётчик: испорченный — 0.
fn soft_count(value: &J, key: &str) -> i64 {
    at(value, key).int().unwrap_or(0).max(0)
}

fn array<'a>(value: &'a J, key: &str, message: &str) -> Read<&'a [J]> {
    at(value, key).arr().ok_or_else(|| SaveError(message.to_owned()))
}

fn soft_array<'a>(value: &'a J, key: &str) -> &'a [J] {
    at(value, key).arr().unwrap_or(&[])
}

fn product(value: &J, place: &str) -> Read<Product> {
    let id = value.str().unwrap_or("");
    Product::parse(id).ok_or_else(|| SaveError(format!("{place}: неизвестный товар {id}")))
}

fn cell_number(value: &J) -> Option<i32> {
    value.int().filter(|n| n.unsigned_abs() <= MAX_COORDINATE as u64).map(|n| n as i32)
}

fn read_tile(value: &J) -> Option<Tile> {
    Some(tile(cell_number(at(value, "col"))?, cell_number(at(value, "row"))?))
}

fn read_point(value: &J) -> Option<(f64, f64)> {
    let axis = |key| at(value, key).num().filter(|v| v.abs() <= MAX_COORDINATE);
    Some((axis("x")?, axis("y")?))
}

/// ID предметов, объектов и сотрудников не повторяются.
#[derive(Default)]
struct UniqueIds(std::collections::HashSet<Id>);

impl UniqueIds {
    fn read(&mut self, value: &J, place: &str) -> Read<Id> {
        let id: Id = at(value, "id").str().ok_or_else(|| SaveError(format!("{place}: нет ID")))?.into();
        if self.0.insert(id.clone()) { Ok(id) } else { fail(format!("{place}: ID {id} повторяется")) }
    }
}

/// Партии совпадают с количеством, себестоимость — целые центы.
fn read_batches(value: &J, max: i64, place: &str) -> Read<(i64, Vec<Batch>)> {
    let total = count(at(value, "count"), max, &format!("{place}: недопустимое количество"))?;
    let mut batches = Vec::new();
    for b in array(value, "batches", &format!("{place}: нет партий"))? {
        let batch = at(b, "count").int().zip(at(b, "unitCostCents").int());
        match batch.filter(|(n, cost)| (1..=max).contains(n) && *cost >= 0) {
            Some((count, unit_cost)) => batches.push(Batch { count, unit_cost }),
            None => return fail(format!("{place}: неверная партия")),
        }
    }
    check(total_count(&batches) == total, &format!("{place}: партии не сходятся с количеством"))?;
    Ok((total, batches))
}

fn read_item(value: &J, ids: &mut UniqueIds, place: &str) -> Read<Item> {
    let kind = match text(value, "kind") {
        "box" => {
            let (count, batches) = read_batches(value, BOX_CAPACITY, place)?;
            let product = if count > 0 { Some(product(at(value, "productId"), place)?) } else { None };
            ItemKind::Box { product, count, batches }
        }
        "goods" => ItemKind::Goods { product: product(at(value, "productId"), place)?, unit_cost: soft_count(value, "unitCostCents") },
        "mop" => ItemKind::Mop,
        _ => return fail(format!("{place}: неизвестный предмет")),
    };
    // Место предмета в коробке или руках не важно, на полу его проверяет read_scene.
    let (x, y) = read_point(value).unwrap_or_default();
    Ok(Item { id: ids.read(value, place)?, kind, x, y, order: at(value, "order").int().unwrap_or(0) })
}

fn read_slot(value: &J, equip: Equip, place: &str) -> Read<Slot> {
    let (count, batches) = read_batches(value, MAX_SLOT_CAPACITY, place)?;
    let stocked = if count > 0 { Some(product(at(value, "productId"), place)?) } else { None };
    check(stocked.is_none_or(|p| can_sell_on(p, equip)), &format!("{place}: товар не для этого стеллажа"))?;
    let assigned = Some(at(value, "assignedProductId")).filter(|v| !v.is_null() && v.str() != Some(""));
    Ok(Slot { product: stocked, assigned: assigned.map(|id| product(id, place)).transpose()?, count, batches })
}

fn read_object(value: &J, ids: &mut UniqueIds) -> Read<Object> {
    let id = ids.read(value, "Объект")?;
    let Some((equip, at_tile)) = Equip::parse(text(value, "type")).zip(read_tile(value)) else {
        return fail(format!("Объект {id}: неизвестный тип или место"));
    };
    let mut object = Object::new(id.clone(), equip, at_tile.col, at_tile.row);
    object.wall_contact = read_tile(at(value, "wallContactAt"));
    if let Some(slots) = at(value, "slots").arr() {
        check(slots.len() == object.slots.len(), &format!("Объект {id}: число полок"))?;
        for (i, slot) in slots.iter().enumerate() {
            object.slots[i] = read_slot(slot, equip, &format!("Полка {id}#{i}"))?;
        }
    }
    if let Some(cells) = at(value, "cells").arr() {
        check(cells.len() == object.cells.len(), &format!("Стеллаж {id}: число мест"))?;
        for (i, stored) in cells.iter().enumerate().filter(|(_, c)| !c.is_null()) {
            let item = read_item(stored, ids, &format!("Стеллаж {id}@{i}"))?;
            check(item.is_box(), &format!("Стеллаж {id}@{i}: не коробка"))?;
            object.cells[i] = Some(item);
        }
    }
    let baking = at(value, "baking");
    if !baking.is_null() {
        let product = product(at(baking, "productId"), &format!("Печь {id}"))?;
        let read = at(baking, "unitCostCents").int().zip(at(baking, "left").num());
        let Some((unit_cost, left)) = read.filter(|_| product.is_baked()) else { return fail(format!("Печь {id}")) };
        object.baking = Some(Baking { product, unit_cost, left });
    }
    let ready = at(value, "ready");
    if !ready.is_null() {
        let item = read_item(ready, ids, &format!("Печь {id}"))?;
        let is_bread = item.box_product().is_some_and(Product::is_baked) && item.box_count().is_some_and(|n| n <= BAKE_BATCH);
        check(is_bread, &format!("Печь {id}"))?;
        object.ready = Some(item);
    }
    let (break_at, broken) = (value.get("breakAt"), value.get("broken"));
    object.break_at = break_at.and_then(J::int);
    object.broken = broken.and_then(J::num).filter(|s| *s >= 0.0);
    let is_read = break_at.is_some() == object.break_at.is_some() && broken.is_some() == object.broken.is_some();
    check(is_read, &format!("Объект {id}: поломка"))?;
    Ok(object)
}

/// Содержимое сцены поверх начальной: оборудование — в пределах помещения и без наложений.
fn read_scene(scene: &mut Scene, value: &J, ids: &mut UniqueIds) -> Read<()> {
    let bad = format!("Сцена {}", scene.id.id());
    for object in std::mem::take(&mut scene.objects) {
        scene.occupy(&object, false);
    }
    for saved in array(value, "objects", &bad)? {
        let object = read_object(saved, ids)?;
        if !object.equip.info().passable {
            // Стену не проверяем: настенный стеллаж законно стоит на клетке стены.
            check(object.tiles().all(|t| scene.map.in_bounds(t)), &format!("Объект {} вне помещения", object.id))?;
            check(!object.tiles().any(|t| scene.map.is_blocked(t)), &format!("Объект {} наложен на другой", object.id))?;
            scene.occupy(&object, true);
        }
        scene.objects.push(object);
    }
    for saved in array(value, "items", &bad)? {
        let item = read_item(saved, ids, "Предмет")?;
        check(read_point(saved).is_some(), &format!("Предмет {}: место", item.id))?;
        scene.items.push(item);
    }
    for saved in array(value, "dirt", &bad)? {
        let id = ids.read(saved, "Пятно")?;
        let Some(at) = read_tile(saved) else { return fail(format!("Пятно {id}")) };
        scene.dirt.push(Dirt { id, at });
    }
    scene.item_order = at(value, "itemOrder").int().unwrap_or(0);
    Ok(())
}

fn read_day_stats(value: &J) -> DayStats {
    let cents = |v: &J, key: &str| at(v, key).int().unwrap_or(0);
    let expense = |e: &J| Some((Category::parse(text(e, "category"))?, cents(e, "cents")));
    DayStats {
        revenue: cents(value, "revenueCents"),
        income: cents(value, "incomeCents"),
        expenses: soft_array(value, "expenses").iter().filter_map(expense).collect(),
        units_sold: cents(value, "unitsSold"),
    }
}

fn read_player(value: &J) -> (String, Work) {
    let n = |key| soft_count(value, key);
    let work = Work { served: n("served"), stocked: n("stocked"), cleaned: n("cleaned"), caught: n("caught"), repaired: n("repaired") };
    (text(value, "nickname").to_owned(), work)
}

/// Внешность из команды или сохранения; None — такого персонажа нет.
pub(super) fn parse_skin(value: &J) -> Option<usize> {
    let index = value.get("index")?.int().filter(|i| (0..SKINS as i64 / 2).contains(i))? as usize;
    match value.get("sheet")?.str()? {
        "male" => Some(index),
        "female" => Some(index + SKINS / 2),
        _ => None,
    }
}

fn read_skin(value: &J) -> usize {
    let index = at(value, "index").int().filter(|i| (0..SKINS as i64 / 2).contains(i)).unwrap_or(0) as usize;
    index + if text(value, "sheet") == "female" { SKINS / 2 } else { 0 }
}

/// Событие и задание дня.
pub fn read_events(value: &J) -> Read<DayEvents> {
    let error = |what: &str| SaveError(what.to_owned());
    let today = at(value, "today");
    let time = |key| at(today, key).int().ok_or_else(|| error("Событие дня: время"));
    let category = || ProductCategory::parse(text(today, "category")).ok_or_else(|| error("Событие дня: категория"));
    let done = at(today, "done").bool().unwrap_or(false);
    let event = match text(today, "type") {
        _ if today.is_null() => None,
        "rush" => Some(Event::Rush { from: time("from")? }),
        "holiday" => Some(Event::Holiday { category: category()? }),
        "inspection" => Some(Event::Inspection { at: time("at")?, done }),
        "wholesale" => Some(Event::Wholesale {
            product: product(at(today, "productId"), "Событие дня")?,
            boxes: count(at(today, "boxes"), 100, "Событие дня: заказ")?,
            reward: count(at(today, "rewardCents"), MAX_REWARD_CENTS, "Событие дня: заказ")?,
            done,
        }),
        "sale" => Some(Event::Sale { category: category()? }),
        "rain" => Some(Event::Rain),
        _ => return fail("Событие дня"),
    };
    let goal = at(value, "goal");
    let goal = Goal {
        kind: GoalKind::parse(text(goal, "type")).ok_or_else(|| error("Задание дня"))?,
        target: at(goal, "target").int().ok_or_else(|| error("Задание дня"))?,
        reward: count(at(goal, "rewardCents"), MAX_REWARD_CENTS, "Задание дня")?,
        done: at(goal, "done").bool().unwrap_or(false),
    };
    Ok(DayEvents { today: event, goal })
}

fn read_member(value: &J, ids: &mut UniqueIds) -> Read<Member> {
    let id = ids.read(value, "Сотрудник")?;
    let bad = |what: &str| SaveError(format!("Сотрудник {id}{what}"));
    let pending = at(value, "pendingRole");
    let pending_role = pending.str().and_then(Role::parse);
    let role = Role::parse(text(value, "role")).filter(|_| pending.is_null() || pending_role.is_some());
    let salary = at(value, "salaryCents").int().filter(|n| (1..=MAX_PRICE_CENTS).contains(n));
    let mut member = Member {
        role: role.ok_or_else(|| bad(": должность"))?,
        name: text(value, "name").chars().take(MAX_SHOP_NAME_LENGTH).collect(),
        pending_role,
        skin: read_skin(at(value, "skin")),
        salary: salary.ok_or_else(|| bad(""))?,
        raised: at(value, "raised").bool().unwrap_or(false),
        efficiency: at(value, "efficiency").int().unwrap_or(START_EFFICIENCY).clamp(1, MAX_EFFICIENCY),
        hired_day: at(value, "hiredDay").int().unwrap_or(1),
        hire_seq: at(value, "hireSeq").int().unwrap_or(0),
        scene: SceneId::parse(text(value, "sceneId")).ok_or_else(|| bad(""))?,
        ..Member::default()
    };
    (member.body.x, member.body.y) = read_point(value).ok_or_else(|| bad(""))?;
    member.body.dir = Dir::parse(text(value, "direction")).unwrap_or_default();
    member.id = id;
    Ok(member)
}

impl Game {
    /// Магазин из сохранения. Проверяется всё: при любой ошибке не загружается ничего.
    pub fn restore(data: &J, rng: Rng, host: Id) -> Read<Game> {
        check(data.is_obj(), "Нет данных")?;
        check(at(data, "version").int() == Some(SAVE_VERSION), "Неизвестная версия сохранения")?;
        let mut game = Game::new(rng, host);
        let ids = &mut UniqueIds::default();

        game.ids.next = at(data, "objectIdsNext").int().filter(|n| *n > 0).ok_or_else(|| SaveError("Счётчик ID".into()))?;
        let by = at(data, "expansionsBy");
        for scene in [SceneId::Hall, SceneId::Warehouse] {
            let times = count(at(by, scene.id()), MAX_SAVED_EXPANSIONS, "Расширения по помещениям")?;
            game.expansions_by[scene as usize] = times;
            game.scenes[scene as usize].grow(times);
        }
        check(at(data, "expansions").int() == Some(game.expansions()), "Число расширений не сходится")?;
        // До полок: от улучшений зависит их вместимость.
        game.read_progression(data)?;
        for scene in &mut game.scenes {
            // В сохранениях до 2026-12-24 пекарни и кафе нет: они как новые.
            let is_new = matches!(scene.id, SceneId::Bakery | SceneId::Cafe);
            let saved = at(at(data, "scenes"), scene.id.id());
            if saved.is_null() && is_new {
                continue;
            }
            scene.items.clear();
            read_scene(scene, saved, ids)?;
        }
        for unit in soft_array(data, "unpaidGoods") {
            let product = product(at(unit, "productId"), "Неоплаченный товар")?;
            game.return_to_shelves(Unit { product, unit_cost: soft_count(unit, "unitCostCents") });
        }

        let saved = at(data, "player");
        let Some((scene, (x, y))) = SceneId::parse(text(saved, "sceneId")).zip(read_point(saved)) else { return fail("Игрок") };
        let host = &mut game.sessions[0];
        (host.player.scene, host.player.x, host.player.y) = (scene, x, y);
        host.player.dir = Dir::parse(text(saved, "direction")).unwrap_or_default();
        let carrying = at(saved, "carrying");
        host.carrying = if carrying.is_null() { None } else { Some(read_item(carrying, ids, "Предмет в руках")?) };
        // В старых сохранениях персонажа нет.
        host.skin = parse_skin(at(saved, "skin")).unwrap_or(host.skin);

        game.read_economy(data)?;
        game.read_day(data)?;

        let saved = at(data, "staff");
        for member in array(saved, "members", "Сотрудники")? {
            game.staff.members.push(read_member(member, ids)?);
        }
        game.staff.next_id = at(saved, "nextId").int().ok_or_else(|| SaveError("Сотрудники".into()))?;
        for (role, slots) in ROLES.iter().zip(&mut game.staff.slots) {
            if let Some(saved) = at(at(saved, "slots"), role.id).int() {
                *slots = saved.clamp(0, 1000);
            }
        }

        game.read_shop(data)?;

        for card in array(data, "achievements", "Достижения")?.iter().filter_map(|id| Card::parse(id.str()?)) {
            if !game.achievements.contains(&card) {
                game.achievements.push(card);
            }
        }
        // Старое сохранение: выполненное по статистике — сразу, без уведомлений.
        game.earn_achievements();
        Ok(game)
    }

    /// Уровень, улучшения и события дня. В старых сохранениях улучшений и событий нет.
    fn read_progression(&mut self, data: &J) -> Read<()> {
        let saved = at(data, "progression");
        self.progression.level = count(at(saved, "level"), MAX_LEVEL, "Развитие")?;
        self.progression.points = count(at(saved, "points"), MAX_LEVEL, "Развитие")?;
        for upgrade in Upgrade::all() {
            if let Some(step) = at(saved, "upgrades").get(upgrade.id()) {
                self.progression.upgrades[upgrade as usize] = count(step, upgrade.max_step(), &format!("Улучшение {}", upgrade.id()))?;
            }
        }
        if let Some(events) = data.get("events") {
            self.events = read_events(events)?;
        }
        Ok(())
    }

    /// Звёзды, помещения, постоянные покупатели, обучение. В старых сохранениях их нет.
    fn read_shop(&mut self, data: &J) -> Read<()> {
        let saved = at(data, "stars");
        if !saved.is_null() {
            self.stars.count = count(at(saved, "count"), MAX_STARS, "Звёзды")?;
            self.stars.clean_days = count(at(saved, "cleanDays"), 1_000_000, "Звёзды")?;
            check(self.stars.count > 0, "Звёзды")?;
        }
        for room in Room::all() {
            if at(at(data, "rooms"), room.id()).bool().unwrap_or(false) {
                self.set_open(room);
            }
        }
        for saved in soft_array(data, "regulars") {
            let known = REGULARS.iter().position(|p| p.id == text(saved, "id"));
            let Some(regular) = known.map(|index| &mut self.regulars.list[index]) else { continue };
            const BAD: &str = "Постоянный покупатель";
            let wish = at(saved, "wish");
            *regular = Regular {
                visits: count(at(saved, "visits"), 1_000_000, BAD)?,
                hearts: count(at(saved, "hearts"), MAX_HEARTS, BAD)?,
                wish: if wish.is_null() { None } else { Some(product(wish, BAD)?) },
                gifted: at(saved, "gifted").bool().ok_or_else(|| SaveError(BAD.into()))?,
                comes_at: at(saved, "comesAt").int(),
            };
        }
        // Старые сохранения: в tutorial — шаг прежнего обучения, без цен и вора; нет и его — пройдено, если магазин
        // уже работал.
        self.tutorial = match (data.get("lesson"), data.get("tutorial").map(J::int)) {
            (Some(step), _) => count(step, TUTORIAL_DONE, "Обучение")?,
            (None, Some(Some(step @ 0..=3))) => step,
            (None, Some(Some(4))) => 5,
            (None, Some(_)) => TUTORIAL_DONE,
            (None, None) if self.day.day > 1 || self.stats.customers_served > 0 => TUTORIAL_DONE,
            (None, None) => 0,
        };
        Ok(())
    }

    fn read_economy(&mut self, data: &J) -> Read<()> {
        let saved = at(data, "ledger");
        self.ledger.balance = at(saved, "balanceCents").int().ok_or_else(|| SaveError("Баланс".into()))?;
        self.ledger.gross_revenue = count(at(saved, "grossRevenueCents"), MAX_SAFE, "Баланс")?;
        self.ledger.units_sold_total = count(at(saved, "unitsSoldTotal"), MAX_SAFE, "Продано")?;
        self.ledger.units_sold_today = count(at(saved, "unitsSoldToday"), MAX_SAFE, "Продано")?;
        for entry in array(saved, "today", "Журнал дня")? {
            let [category, cents] = entry.arr().unwrap_or_default() else { return fail("Журнал дня") };
            let cents = cents.int().ok_or_else(|| SaveError("Журнал дня".into()))?;
            if let Some(category) = category.str().and_then(Category::parse) {
                self.ledger.today.push((category, cents));
            }
        }
        for saved in array(data, "market", "Цены")? {
            let product = product(at(saved, "id"), "Цена")?;
            let bad = format!("Цена {}", product.id());
            let price = self.market.price_mut(product);
            price.purchase = count(at(saved, "purchasePriceCents"), MAX_PRICE_CENTS, &bad)?;
            price.retail = count(at(saved, "retailPriceCents"), MAX_PRICE_CENTS, &bad)?;
            price.sold_today = count(at(saved, "soldToday"), MAX_SAFE, &bad)?;
            price.asked = soft_count(saved, "asked");
            check(price.purchase > 0, &bad)?;
        }
        let saved = at(data, "discounts");
        for entry in soft_array(saved, "active") {
            let [id, percent] = entry.arr().unwrap_or_default() else { return fail("Скидка") };
            let product = product(id, "Скидка")?;
            self.discounts.active.push((product, count(percent, 100, &format!("Скидка {}", product.id()))?));
        }
        let cancelled = soft_array(saved, "cancelledToday").iter().filter_map(|id| Product::parse(id.str()?));
        self.discounts.cancelled_today.extend(cancelled);

        let name = at(data, "shopName");
        self.shop_name = name.str().map(str::to_owned);
        let fits = self.shop_name.as_ref().is_none_or(|n| n.chars().count() <= MAX_SHOP_NAME_LENGTH);
        check(fits && (name.is_null() || self.shop_name.is_some()), "Название магазина")
    }

    fn read_day(&mut self, data: &J) -> Read<()> {
        let saved = at(data, "reputation");
        let points = |key: &str| at(saved, key).num().filter(|v| (0.0..=100.0).contains(v));
        self.rep.value = points("value").ok_or_else(|| SaveError("Репутация".into()))?;
        self.rep.day_start_value = points("dayStartValue").unwrap_or(self.rep.value);
        self.rep.price_event = soft_array(saved, "hourEvents").iter().any(|e| e.str() == Some("price"));
        self.rep.checked_hour = at(saved, "checkedHour").int();
        self.rep.penalized_today = at(saved, "penalizedToday").bool().unwrap_or(false);
        for product in soft_array(saved, "missing").iter().filter_map(|id| Product::parse(id.str()?)) {
            self.rep.note_missing(product);
        }

        let saved = at(data, "day");
        let day = at(saved, "day").int().filter(|d| *d >= 1).zip(Phase::parse(text(saved, "phase")));
        let minutes = at(saved, "minutes").num().filter(|m| (DAY_START_MINUTES..=DAY_END_MINUTES).contains(m));
        let Some((day, phase)) = day else { return fail("День") };
        let Some(minutes) = minutes else { return fail("Время") };
        self.day = Day { day, minutes, phase };

        let saved = at(data, "daySummary");
        if !saved.is_null() {
            let Some(remaining) = at(saved, "remaining").num() else { return fail("Итоги дня") };
            let reputation = |key| at(at(saved, "reputation"), key).num().unwrap_or(self.rep.value);
            self.day_summary = Some(DaySummary {
                day: at(saved, "day").int().unwrap_or(day),
                stats: read_day_stats(at(saved, "stats")),
                reputation: (reputation("from"), reputation("to")),
                goal_done: at(saved, "goalDone").bool().unwrap_or(false),
                star: at(saved, "star").int(),
                players: soft_array(saved, "players").iter().map(read_player).collect(),
                remaining: remaining.min(DAY_SUMMARY_SECONDS),
            });
        }
        // Без итогов их экран не закончится.
        check(phase != Phase::Summary || self.day_summary.is_some(), "Итоги дня: нет данных")?;
        let saved = at(data, "defeat");
        if saved.is_obj() {
            self.defeat = Some(Defeat {
                day: at(saved, "day").int().unwrap_or(day),
                reason: text(saved, "reason").to_owned().into(),
                stats: read_day_stats(at(saved, "stats")),
            });
        }

        let saved = at(data, "plan");
        let minutes: Option<Vec<f64>> = array(saved, "schedule", "План покупателей")?.iter().map(J::num).collect();
        let Some(schedule) = minutes else { return fail("План покупателей") };
        self.customers.plan = Plan {
            total: soft_count(saved, "total"),
            spawned: (soft_count(saved, "spawned") as usize).min(schedule.len()),
            schedule,
            served: soft_count(saved, "served"),
            left_empty: soft_count(saved, "leftEmpty"),
            factor: at(saved, "factor").num(),
            group_max: at(saved, "groupMax").int(),
        };

        let saved = at(data, "stats");
        for record in array(saved, "history", "Статистика")? {
            let int = |key| at(record, key).int().unwrap_or(0);
            self.stats.history.push(DayRecord {
                day: int("day"),
                revenue: int("revenueCents"),
                expenses: int("expensesCents"),
                profit: int("profitCents"),
                units_sold: int("unitsSold"),
                customers: int("customers"),
                reputation: at(record, "reputation").num().unwrap_or(0.0),
            });
        }
        self.stats.customers_served = soft_count(saved, "customersServed");
        self.stats.served_today = soft_count(saved, "servedToday");
        self.stats.thieves_caught = soft_count(saved, "thievesCaught");
        self.stats.staff_hired = soft_count(saved, "staffHired");
        self.stats.dirt_cleaned = soft_count(saved, "dirtCleaned");
        self.stats.boxes_trashed = soft_count(saved, "boxesTrashed");
        self.stats.discounts_applied = soft_count(saved, "discountsApplied");
        self.stats.repaired = soft_count(saved, "repaired");
        self.stats.units_spoiled = soft_count(saved, "unitsSpoiled");
        self.stats.goals_done = soft_count(saved, "goalsDone");
        self.stats.coffee_sold = soft_count(saved, "coffeeSold");
        self.stats.baked = soft_count(saved, "baked");
        self.stats.cafe_served = soft_count(saved, "cafeServed");
        self.stats.quarrels_calmed = soft_count(saved, "quarrelsCalmed");
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shop_name_is_measured_in_characters() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        let mut is_saved = |name: String| {
            game.shop_name = Some(name);
            Game::restore(&game.serialize(), Rng::seeded(1), "p1".into()).is_ok()
        };
        assert!(is_saved("🛒".repeat(24)));
        assert!(!is_saved("🛒".repeat(25)));
    }
}
