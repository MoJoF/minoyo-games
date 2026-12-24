//! Состояние мира для клиентов: всё, что видят игроки. Клиент читает его в save/net-state.js (applyNetState).
//!
//! Map и Set упакованы как `{"$m": [[ключ, значение]]}` и `{"$s": [...]}`. Дробные числа — до сотых: точнее
//! на экране не видно, а в изменениях координаты занимали бы больше половины объёма. Точно передаётся только
//! положение игрока — по нему клиент поправляет предсказание. Маршруты персонажей не отправляются.

use super::build::{Build, Entry};
use super::customers::{Customer, Say};
use super::interaction::{About, Grid, Interaction, Target};
use super::math::round;
use super::save::{
    day_summary_json, defeat_json, dirt_json, events_json, item_json, list, object_json, plan_json, regulars_json,
    rooms_json, skin_json, slots_json, stars_json, stats_json, tile_json, units_json, upgrades_json,
};
use super::regulars::REGULARS;
use super::staff::{BreadFrom, CellRef, Job, Member, Task};
use super::world::{Id, Object, SceneId};
use super::catalog::Product;
use super::{Game, Session};
use crate::json::J;
use crate::obj;

/// Версия формата: клиент другой версии состояние не примет.
const NET_STATE_VERSION: i64 = 3;

fn r2(v: f64) -> f64 {
    if v.fract() == 0.0 { v } else { round(v * 100.0) / 100.0 }
}

fn map(entries: J) -> J {
    obj! { "$m" => entries }
}

fn set(values: J) -> J {
    obj! { "$s" => values }
}

fn products(items: &[Product]) -> J {
    list(items, |p| p.id().into())
}

fn cell_json(c: &CellRef) -> J {
    obj! { "rackId" => &c.rack, "index" => c.index }
}

/// Оборудование: робот-пылесос — вместе с тем, где он едет.
fn placed_json(o: &Object) -> J {
    let mut json = object_json(o, r2);
    if let Some(bot) = &o.bot {
        let b = &bot.body;
        let bot = obj! {
            "x" => r2(b.x),
            "y" => r2(b.y),
            "direction" => b.dir.id(),
            "isMoving" => b.is_moving,
            "walkDistance" => r2(b.walk_distance),
            "dirtId" => bot.dirt.as_ref().map(J::from),
            "timer" => r2(bot.timer),
        };
        json.push("bot", bot);
    }
    json
}

// ---------- игрок ----------

fn grid_json(grid: &Grid) -> J {
    obj! { "group" => &grid.group, "row" => grid.row, "col" => grid.col, "priority" => grid.priority }
}

fn target_json(t: &Target) -> J {
    let mut json = obj! {
        "id" => t.id.clone(),
        "sceneId" => t.scene.id(),
        "rect" => obj! { "x" => r2(t.rect.x), "y" => r2(t.rect.y), "w" => r2(t.rect.w), "h" => r2(t.rect.h) },
        "kind" => if t.is_pickup() { "pickup" } else { "action" },
        "holdSeconds" => t.hold_seconds,
        "available" => t.is_available(),
        "unavailableReason" => t.refusal.unwrap_or(""),
    };
    if !t.is_pickup() {
        json.push("hintKey", "interact");
    }
    match &t.about {
        About::Item(_) | About::Object(_) | About::Oven(_) => {}
        About::Computer => json.push("computer", true),
        About::Checkout(_) => json.push("checkout", true),
        About::Thief(_) => json.push("thief", true),
        About::Dirt(_) => json.push("dirt", true),
        About::Repair(_) => json.push("repair", true),
        About::Guest(_) => json.push("guest", true),
        About::Quarrel => json.push("quarrel", true),
        About::Bake { oven, product, grid } => {
            json.push("bake", obj! { "ovenId" => oven, "productId" => product.id() });
            json.push("grid", grid_json(grid));
        }
        About::Slot { object, index, grid, .. } | About::Cell { object, index, grid } => {
            let place = obj! { "objectId" => object, "index" => *index };
            json.push(if matches!(t.about, About::Slot { .. }) { "slot" } else { "cell" }, place);
            json.push("grid", grid_json(grid));
            if let About::Slot { put, take, .. } = t.about {
                json.push("actions", obj! { "put" => put, "take" => take });
            }
        }
    }
    json
}

fn interaction_json(i: &Interaction) -> J {
    obj! {
        "sceneId" => i.scene.map(SceneId::id),
        "candidates" => list(&i.candidates, target_json),
        "selected" => i.selected.as_ref().map(target_json),
        "hold" => i.hold.as_ref().map(|(t, progress)| obj! { "target" => target_json(t), "progress" => r2(*progress) }),
        "message" => i.message.map(|(text, remaining)| obj! { "text" => text, "remaining" => r2(remaining) }),
        "requireRelease" => i.require_release,
    }
}

fn entry_json(scene: SceneId, entry: &Entry) -> J {
    let deal = |kind: &'static str, object: &Object, key: &'static str, cents: i64| {
        let mut json = obj! { "kind" => kind, "sceneId" => scene.id(), "object" => object_json(object, r2) };
        json.push(key, cents);
        json
    };
    match entry {
        Entry::Buy { object, cost } => deal("buy", object, "cost", *cost),
        Entry::Sell { object, refund } => deal("sell", object, "refund", *refund),
        Entry::Move { id, from, to } => {
            obj! { "kind" => "move", "sceneId" => scene.id(), "id" => id, "from" => tile_json(*from), "to" => tile_json(*to) }
        }
    }
}

fn build_json(b: &Build) -> J {
    let held = |h: &super::build::Held| obj! { "id" => &h.id, "typeId" => h.equip.id(), "from" => tile_json(h.from) };
    obj! {
        "sceneId" => b.scene.id(),
        "typeId" => b.equip.map(|e| e.id()),
        "held" => b.held.as_ref().map(held),
        "cursor" => tile_json(b.cursor),
        "repeat" => r2(b.repeat),
        "undoStack" => list(&b.undo, |e| entry_json(b.scene, e)),
        "redoStack" => list(&b.redo, |e| entry_json(b.scene, e)),
        "message" => b.message,
    }
}

fn session_json(s: &Session) -> J {
    let p = &s.player;
    obj! {
        "id" => &s.id,
        "nickname" => s.nickname.clone(),
        "order" => s.order,
        "skin" => skin_json(s.skin),
        "street" => obj! { "decor" => p.street.decor, "holiday" => p.street.holiday },
        "player" => obj! {
            "sceneId" => p.scene.id(),
            "x" => p.x,
            "y" => p.y,
            "direction" => p.dir.id(),
            "isMoving" => p.is_moving,
            "walkDistance" => p.walk_distance,
        },
        "carrying" => s.carrying.as_ref().map(item_json),
        "transfer" => s.transfer.as_ref().map(|t| obj! { "shelfId" => &t.shelf, "slot" => t.slot }),
        "cashier" => s.cashier.as_ref().map(|id| obj! { "checkoutId" => id }),
        "computerOpen" => s.computer_open,
        "build" => s.build.as_ref().map(build_json),
        "menuOpen" => s.menu_open,
        "interaction" => interaction_json(&s.interaction),
        "inputSeq" => s.input_seq,
        "inputOwed" => s.input_owed,
        "offline" => s.offline,
        "ping" => s.ping,
    }
}

// ---------- персонал и покупатели ----------

fn task_json(t: &Task) -> J {
    let kind = match t.job {
        Job::Checkout { .. } => "checkout",
        Job::Deliver { .. } => "deliver",
        Job::Restock { .. } => "restock",
        Job::Chase { .. } => "chase",
        Job::Collect { .. } => "collect",
        Job::Clean { .. } => "clean",
        Job::Repair { .. } => "repair",
        Job::Bread { .. } => "bread",
        Job::Bake { .. } => "bake",
        Job::Guest { .. } => "guest",
        Job::Calm => "calm",
    };
    let mut json = obj! { "type" => kind, "step" => t.step.id(), "timer" => r2(t.timer) };
    match &t.job {
        Job::Checkout { checkout, serving } => {
            json.push("checkoutId", checkout);
            json.push("serving", *serving);
        }
        Job::Deliver { item } => json.push("boxId", item),
        Job::Restock { shelf, product, source } => {
            json.push("shelfId", shelf);
            json.push("productId", product.id());
            let mut place = obj! { "sceneId" => SceneId::Warehouse.id(), "boxId" => &source.item };
            match &source.cell {
                Some(cell) => {
                    place.push("kind", "cell");
                    place.push("rackId", &cell.rack);
                    place.push("index", cell.index);
                }
                None => place.push("kind", "floor"),
            }
            json.push("source", place);
        }
        Job::Chase { thief } => json.push("thiefId", thief),
        Job::Collect { item } => json.push("itemId", item),
        Job::Clean { dirt, scene } => {
            json.push("dirtId", dirt);
            json.push("sceneId", scene.id());
        }
        Job::Repair { target } => json.push("targetId", target),
        Job::Bread { from, item, shelf } => {
            match from {
                BreadFrom::Oven(oven) => json.push("ovenId", oven),
                BreadFrom::Floor(scene) => {
                    json.push("ovenId", J::Null);
                    json.push("sceneId", scene.id());
                }
            }
            json.push("boxId", item);
            json.push("shelfId", shelf);
        }
        Job::Bake { oven, product } => {
            json.push("ovenId", oven);
            json.push("productId", product.id());
        }
        Job::Guest { guest } => json.push("guestId", guest),
        Job::Calm => {}
    }
    if let Some(object) = &t.object {
        json.push("objectId", object);
    }
    if let Some(cell) = &t.cell {
        json.push("cell", cell_json(cell));
    }
    json
}

fn member_json(m: &Member) -> J {
    obj! {
        "id" => &m.id,
        "role" => m.role.id(),
        "name" => m.name.clone(),
        "pendingRole" => m.pending_role.map(|r| r.id()),
        "skin" => skin_json(m.skin),
        "salaryCents" => m.salary,
        "raised" => m.raised,
        "efficiency" => m.efficiency,
        "hiredDay" => m.hired_day,
        "hireSeq" => m.hire_seq,
        "sceneId" => m.scene.id(),
        "x" => r2(m.body.x),
        "y" => r2(m.body.y),
        "direction" => m.body.dir.id(),
        "isMoving" => m.body.is_moving,
        "walkDistance" => r2(m.body.walk_distance),
        "carrying" => m.carrying.as_ref().map(item_json),
        "task" => m.task.as_ref().map(task_json),
        "seatedAt" => m.seated_at.as_ref().map(J::from),
    }
}

fn customer_json(c: &Customer) -> J {
    let id = |id: &Option<Id>| J::from(id.as_ref().map(J::from));
    let says = |(what, left): (Say, f64)| {
        let product = if let Say::Missing(product) = what { Some(product.id()) } else { None };
        obj! { "what" => what.id(), "productId" => product, "left" => r2(left) }
    };
    obj! {
        "id" => &c.id,
        "skin" => skin_json(c.skin),
        "regular" => c.regular.map(|index| REGULARS[index].id),
        "sceneId" => c.scene.id(),
        "x" => r2(c.body.x),
        "y" => r2(c.body.y),
        "direction" => c.body.dir.id(),
        "isMoving" => c.body.is_moving,
        "walkDistance" => r2(c.body.walk_distance),
        "state" => c.state.id(),
        "inside" => c.inside,
        "list" => products(&c.list),
        "pending" => products(&c.pending),
        "skipped" => products(&c.skipped),
        "rechecked" => c.rechecked,
        "basket" => units_json(&c.basket),
        "scanned" => c.scanned,
        "shelfId" => id(&c.shelf),
        "shelfTries" => i64::from(c.retried),
        "checkoutId" => id(&c.checkout),
        "timer" => r2(c.timer),
        "thief" => c.is_thief,
        "stolen" => units_json(&c.stolen),
        "quota" => c.quota,
        "alarmed" => c.alarmed,
        "dirtIn" => c.dirt_in.map(r2),
        "queuedAt" => c.queued_at.map(r2),
        "seat" => c.seat,
        "says" => c.says.map(says),
    }
}

// ---------- мир ----------

impl Game {
    /// Полное состояние; изменения считает delta.rs.
    pub fn net_state(&self) -> J {
        let scenes = self.scenes.iter().map(|s| {
            let json = obj! {
                "objects" => list(&s.objects, placed_json),
                "items" => list(&s.items, item_json),
                "itemOrder" => s.item_order,
                "dirt" => list(&s.dirt, dirt_json),
            };
            (s.id.id().into(), json)
        });
        let price = |p: Product| {
            let e = self.market.price(p);
            let entry = obj! { "purchasePriceCents" => e.purchase, "retailPriceCents" => e.retail, "soldToday" => e.sold_today, "asked" => e.asked };
            J::Arr(vec![p.id().into(), entry])
        };
        let queue = |(checkout, line): &(Id, Vec<Id>)| J::Arr(vec![checkout.into(), list(line, J::from)]);
        obj! {
            "v" => NET_STATE_VERSION,
            "objectIdsNext" => self.ids.next,
            "scenes" => J::Obj(scenes.collect()),
            "sessions" => list(&self.sessions, session_json),
            "ledger" => obj! {
                "balanceCents" => self.ledger.balance,
                "grossRevenueCents" => self.ledger.gross_revenue,
                "unitsSoldTotal" => self.ledger.units_sold_total,
                "today" => map(self.today_json()),
                "unitsSoldToday" => self.ledger.units_sold_today,
            },
            "market" => obj! { "entries" => map(list(Product::all(), price)) },
            "discounts" => obj! {
                "active" => map(self.discounts_json()),
                "cancelledToday" => set(products(&self.discounts.cancelled_today)),
            },
            "progression" => obj! {
                "level" => self.progression.level,
                "points" => self.progression.points,
                "upgrades" => upgrades_json(&self.progression.upgrades),
            },
            "events" => events_json(&self.events),
            "stats" => stats_json(&self.stats),
            "achievements" => obj! { "earned" => set(list(&self.achievements, |c| c.id().into())) },
            "rep" => obj! {
                "value" => r2(self.rep.value),
                "hourEvents" => set(self.hour_events_json()),
                "checkedHour" => self.rep.checked_hour,
                "penalizedToday" => self.rep.penalized_today,
                "dayStartValue" => r2(self.rep.day_start_value),
                "missing" => set(products(&self.rep.missing)),
                "changes" => list(&self.rep.changes, |c| obj! { "delta" => r2(c.0), "remaining" => r2(c.1) }),
            },
            "day" => obj! { "day" => self.day.day, "minutes" => r2(self.day.minutes), "phase" => self.day.phase.id() },
            "staff" => obj! {
                "members" => list(&self.staff.members, member_json),
                "nextId" => self.staff.next_id,
                "slots" => slots_json(&self.staff.slots),
            },
            "customers" => obj! {
                "customers" => list(&self.customers.list, customer_json),
                "nextId" => self.customers.next_id,
                "plan" => plan_json(&self.customers.plan, r2),
                "queues" => map(list(&self.customers.queues, queue)),
                "quarrel" => self.customers.quarrel.as_ref().map(|q| obj! {
                    "a" => &q.a,
                    "b" => &q.b,
                    "checkoutId" => &q.checkout,
                    "left" => r2(q.left),
                }),
                "quarrelIn" => r2(self.customers.quarrel_in),
            },
            "stars" => stars_json(&self.stars),
            "rooms" => rooms_json(&self.rooms),
            "regulars" => obj! { "list" => regulars_json(&self.regulars) },
            "lesson" => self.tutorial,
            "daySummary" => self.day_summary.as_ref().map(|s| day_summary_json(s, r2(s.remaining))),
            "defeat" => self.defeat.as_ref().map(defeat_json),
            "shopName" => self.shop_name.clone(),
            "alarmSeconds" => r2(self.alarm_seconds),
            "balanceChanges" => list(&self.balance_changes, |c| obj! { "cents" => c.0, "remaining" => r2(c.1) }),
            "popups" => list(&self.popups, |p| obj! {
                "sceneId" => p.scene.id(),
                "objectId" => &p.object,
                "slot" => p.slot,
                "text" => p.text.clone(),
                "remaining" => r2(p.remaining),
            }),
            "expansions" => self.expansions(),
            "expansionsBy" => self.expansions_json(),
            "notifications" => obj! {
                "visible" => list(&self.notifications.visible, |n| obj! {
                    "text" => n.text.to_string(),
                    "type" => n.kind.id(),
                    "remaining" => r2(n.remaining),
                }),
                "queue" => list(&self.notifications.queue, |n| obj! { "text" => n.text.to_string(), "type" => n.kind.id() }),
            },
        }
    }
}
