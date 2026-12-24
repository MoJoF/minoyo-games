//! Сверка с клиентом: те же действия ботов в серверной симуляции дают то же состояние, бит в бит.
//! Запись делает tests/parity/trace.mjs (там же — как искать расхождение). Своя запись: PARITY_TRACE=файл cargo test.

use std::path::Path;

use sha2::{Digest, Sha256};
use supermarket_server::json::{self, J};
use supermarket_server::sim::economy::Category;
use supermarket_server::sim::interaction::Press;
use supermarket_server::sim::customers::State;
use supermarket_server::sim::math::Rng;
use supermarket_server::sim::quarrel::Quarrel;
use supermarket_server::sim::save::read_events;
use supermarket_server::sim::world::{tile, SceneId};
use supermarket_server::sim::{Game, Intent};

/// Ключи по алфавиту — как canonical() в trace.mjs.
fn canonical(value: &J) -> J {
    match value {
        J::Arr(list) => J::Arr(list.iter().map(canonical).collect()),
        J::Obj(fields) => {
            let mut fields: Vec<_> = fields.iter().map(|(k, v)| (k.clone(), canonical(v))).collect();
            fields.sort_by(|a, b| a.0.encode_utf16().cmp(b.0.encode_utf16()));
            J::Obj(fields)
        }
        other => other.clone(),
    }
}

/// Начало SHA-256 — как hash() в trace.mjs.
fn hash(text: &str) -> String {
    Sha256::digest(text).iter().take(6).map(|b| format!("{b:02x}")).collect()
}

fn intent(packed: &J) -> Intent {
    let at = |i: usize| packed.arr().and_then(|list| list.get(i));
    let num = |i: usize| at(i).and_then(J::num).unwrap_or(0.0);
    let bits = num(2) as u32;
    let on = |bit: u32| bits & (1 << bit) != 0;
    let corner = at(7).and_then(J::arr).map(|t| tile(t[0].num().unwrap() as i32, t[1].num().unwrap() as i32));
    Intent {
        direction: (num(0), num(1)),
        press: Press {
            pressed: on(0),
            held: on(1),
            switch_dir: num(3),
            nav: (num(4), num(5)),
            point_id: at(6).and_then(J::str).map(str::to_owned),
            point_click: on(4),
        },
        take_pressed: on(2),
        take_held: on(3),
        drop_pressed: on(5),
        undo_pressed: on(6),
        redo_pressed: on(7),
        build_tile: corner,
    }
}

struct Replay {
    game: Game,
    line: usize,
    text: String,
}

impl Replay {
    fn check(&self, what: &str, ours: &str, theirs: &J) {
        if Some(ours) == theirs.str() {
            return;
        }
        let file = Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!("parity-{}.json", std::process::id()));
        std::fs::write(&file, canonical(&self.game.net_state()).to_string()).unwrap();
        panic!(
            "{what} расходится на строке {}: {}\nсостояние сервера: {}\nклиента: node tests/parity/trace.mjs --dump {}\nу нас: {ours}\nу них: {theirs}",
            self.line,
            self.text.chars().take(300).collect::<String>(),
            file.display(),
            self.line,
        );
    }

    fn check_state(&self, theirs: &J) {
        self.check("Состояние", &hash(&canonical(&self.game.net_state()).to_string()), theirs);
    }
}

#[test]
fn same_as_client() {
    let default = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/parity/trace.jsonl");
    let trace = std::fs::read_to_string(std::env::var("PARITY_TRACE").unwrap_or(default.into())).unwrap();
    let mut replay = Replay { game: Game::new(Rng::seeded(0), "p1".into()), line: 0, text: String::new() };
    for (index, text) in trace.lines().enumerate() {
        let line = json::parse(text).unwrap();
        let line = line.arr().unwrap();
        (replay.line, replay.text) = (index + 1, text.to_owned());
        let string = |i: usize| line[i].str().unwrap();
        let int = |i: usize| line[i].int().unwrap();
        let game = &mut replay.game;
        match string(0) {
            "start" => {
                *game = Game::new(Rng::seeded(int(1) as u32), "p1".into());
                replay.check_state(&line[2]);
            }
            "new" => {
                let rng = std::mem::replace(&mut game.rng, Rng::seeded(0));
                *game = Game::new(rng, "p1".into());
                replay.check_state(&line[1]);
            }
            "step" => {
                let intents: Vec<Intent> = line[2].arr().unwrap().iter().map(intent).collect();
                for _ in 0..int(1) {
                    game.update(0.05, &intents);
                }
                replay.check_state(&line[3]);
            }
            "command" => {
                let result = game.execute(&string(1).into(), line[2].str(), line[3].str(), Some(&line[4]));
                replay.check("Ответ на команду", &canonical(&result).to_string(), &line[5]);
            }
            "teleport" => {
                let scene = SceneId::parse(string(2)).unwrap();
                game.session_mut(string(1)).unwrap().player.place(scene, tile(int(3) as i32, int(4) as i32));
            }
            "set" => match string(1) {
                "money" => game.ledger.balance = int(2),
                "minutes" => game.day.minutes = line[2].num().unwrap(),
                "points" => game.progression.points = int(2),
                "events" => game.events = read_events(&line[2]).unwrap(),
                "broken" => {
                    let object = game.scenes[SceneId::Hall as usize].object_mut(line[2].get("id").unwrap().str().unwrap()).unwrap();
                    (object.break_at, object.broken) = (None, line[2].get("seconds").unwrap().num());
                }
                "revenue" => game.ledger.gross_revenue = int(2),
                "sales" => match game.ledger.today.iter_mut().find(|(category, _)| *category == Category::Sales) {
                    Some((_, cents)) => *cents = int(2),
                    None => game.ledger.today.push((Category::Sales, int(2))),
                },
                "stars" => {
                    let field = |key: &str| line[2].get(key).unwrap().int().unwrap();
                    (game.stars.count, game.stars.clean_days) = (field("count"), field("cleanDays"));
                }
                "day" => game.day.day = int(2),
                "lesson" => game.tutorial = int(2),
                "regular" => {
                    let field = |key: &str| line[2].get(key).unwrap().int().unwrap();
                    let regular = &mut game.regulars.list[field("index") as usize];
                    (regular.hearts, regular.comes_at) = (field("hearts"), Some(field("comesAt")));
                }
                "guest" => {
                    let guest = game.customers.get_mut(&line[2].get("id").unwrap().str().unwrap().into()).unwrap();
                    (guest.state, guest.timer) = (State::ToCafe, 0.0);
                    guest.seat = Some(line[2].get("seat").unwrap().int().unwrap() as usize);
                }
                "quarrel" => {
                    let id = |key: &str| line[2].get(key).unwrap().str().unwrap().into();
                    let left = line[2].get("left").unwrap().num().unwrap();
                    game.customers.quarrel = Some(Quarrel { a: id("a"), b: id("b"), checkout: id("checkoutId"), left });
                }
                "reputation" => game.rep.value = line[2].num().unwrap(),
                other => panic!("{other}"),
            },
            "add" => game.add_session(string(1).into(), string(2).to_owned(), int(3)),
            "close" => game.session_mut(string(1)).unwrap().close_computer(),
            "remove" => game.remove_session(string(1)),
            "offline" => game.set_offline(string(1), line[2].bool().unwrap()),
            "reload" => {
                let text = game.serialize().to_string();
                let rng = std::mem::replace(&mut game.rng, Rng::seeded(0));
                replay.check("Сохранение", &hash(&text), &line[2]);
                replay.game = Game::restore(&json::parse(&text).unwrap(), rng, string(1).into()).unwrap();
                replay.check_state(&line[4]);
            }
            other => panic!("{other}"),
        }
    }
    assert!(replay.line > 1000);
}
