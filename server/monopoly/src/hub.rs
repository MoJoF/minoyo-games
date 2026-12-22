//! Комнаты «Монополии» и очередь подбора игры.
//!
//! Сервер не считает правила — здесь только состав комнаты, места игроков и маршруты
//! сообщений: снимок состояния от хоста раздаётся остальным, намерения игроков идут
//! хосту. Поведение перенесено 1:1 с прежним server/index.mjs (Node.js + ws).

use std::collections::HashMap;

use axum::extract::ws::{CloseFrame, Message};
use serde_json::{json, Value};
use tokio::sync::mpsc;
use tracing::info;

use crate::{clean_name, clean_str};

/// Очередь исходящих одного соединения: как буфер ws.send в прежнем сервере,
/// сообщения копятся и не теряются, пока клиент их читает.
pub type Tx = mpsc::UnboundedSender<Message>;

/// Мест в комнате: хост — 0, остальные — по порядку входа.
pub const MAX_PLAYERS: usize = 6;
/// Код комнаты: 6 символов без похожих (0/O, 1/I).
pub const ROOM_CODE_LENGTH: usize = 6;
const CODE_ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ID_ALPHABET: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";

/// Комната по коду приглашения.
struct Room {
    code: String,
    /// Место → id подключённого игрока (None — место свободно, имя сохранено).
    seats: Vec<Option<u64>>,
    /// Имена мест: хранятся и после ухода игрока — вернувшийся занимает своё место по имени.
    names: Vec<String>,
    started: bool,
    /// Сколько мест в игре: остальные — наблюдатели (spectator).
    count: usize,
    /// Последний снимок состояния от хоста — отдаётся поздним гостям.
    last_state: Option<Value>,
}

/// Участник очереди подбора игры.
struct Queued {
    id: u64,
    match_name: Option<String>,
}

/// Код → комната, очередь подбора и все соединения (id → исходящая очередь).
pub struct Hub {
    rooms: HashMap<String, Room>,
    queue: Vec<Queued>,
    conns: HashMap<u64, Tx>,
    /// Игрок → код его комнаты (как ws.room в прежнем сервере).
    room_of: HashMap<u64, String>,
    next_conn: u64,
    seed: u64,
}

/// Место игрока в комнате (None — его нет на месте).
fn seat_of(room: &Room, id: u64) -> Option<usize> {
    room.seats.iter().position(|s| *s == Some(id))
}

/// Состав комнаты: место, имя, на связи, наблюдатель (не попал в состав партии).
fn roster_of(room: &Room) -> Value {
    let players: Vec<Value> = (0..MAX_PLAYERS)
        .map(|i| {
            let name = if room.names[i].is_empty() {
                format!("Игрок {}", i + 1)
            } else {
                room.names[i].clone()
            };
            json!({
                "seat": i,
                "name": name,
                "connected": room.seats[i].is_some(),
                "spectator": room.started && i >= room.count,
            })
        })
        .collect();
    json!({ "t": "roster", "players": players, "started": room.started, "count": room.count })
}

fn send(conns: &HashMap<u64, Tx>, id: u64, msg: Value) {
    if let Some(tx) = conns.get(&id) {
        let _ = tx.send(Message::Text(msg.to_string().into()));
    }
}

fn send_close(conns: &HashMap<u64, Tx>, id: u64, code: u16, reason: &'static str) {
    if let Some(tx) = conns.get(&id) {
        let _ = tx.send(Message::Close(Some(CloseFrame { code, reason: reason.into() })));
    }
}

fn broadcast(conns: &HashMap<u64, Tx>, room: &Room, msg: Value) {
    for id in room.seats.iter().flatten().copied().collect::<Vec<_>>() {
        send(conns, id, msg.clone());
    }
}

fn broadcast_roster(conns: &HashMap<u64, Tx>, room: &Room) {
    broadcast(conns, room, roster_of(room));
}

impl Hub {
    pub fn new(seed: u64) -> Self {
        Hub {
            rooms: HashMap::new(),
            queue: Vec::new(),
            conns: HashMap::new(),
            room_of: HashMap::new(),
            next_conn: 1,
            seed: seed | 1,
        }
    }

    pub fn rooms_count(&self) -> usize {
        self.rooms.len()
    }

    pub fn connections(&self) -> usize {
        self.conns.len()
    }

    /// xorshift64*: кодам и id не нужна криптостойкость, только разнообразие.
    fn random_u64(&mut self) -> u64 {
        self.seed ^= self.seed << 13;
        self.seed ^= self.seed >> 7;
        self.seed ^= self.seed << 17;
        self.seed.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    /// Свободный код комнаты: 6 символов из алфавита без похожих (0/O, 1/I).
    fn new_code(&mut self) -> String {
        loop {
            let mut code = String::with_capacity(ROOM_CODE_LENGTH);
            for _ in 0..ROOM_CODE_LENGTH {
                let r = self.random_u64();
                code.push(CODE_ALPHABET[(r >> 33) as usize % CODE_ALPHABET.len()] as char);
            }
            if !self.rooms.contains_key(&code) {
                return code;
            }
        }
    }

    /// Идентификатор клиента для welcome: 8 символов как Math.random().toString(36) в node.
    pub fn new_id(&mut self) -> String {
        let mut id = String::with_capacity(8);
        for _ in 0..8 {
            let r = self.random_u64();
            id.push(ID_ALPHABET[(r >> 33) as usize % ID_ALPHABET.len()] as char);
        }
        id
    }

    /// Новое соединение (после проверки Origin). id внутренний — не путать с welcome.id.
    pub fn connect(&mut self, tx: Tx) -> u64 {
        let id = self.next_conn;
        self.next_conn += 1;
        self.conns.insert(id, tx);
        id
    }

    /// Соединение закрылось: выйти из очереди и комнаты (как обработчик 'close' в node).
    pub fn disconnect(&mut self, id: u64) {
        self.conns.remove(&id);
        self.unmatch(id);
        self.leave(id);
    }

    /// Сообщение игроку от имени сервера (welcome, pong, fail).
    pub fn send(&self, id: u64, msg: Value) {
        send(&self.conns, id, msg);
    }

    /// Соединение покидает комнату. Хост вышел — комната закрывается для всех.
    pub fn leave(&mut self, id: u64) {
        let Some(code) = self.room_of.remove(&id) else { return };
        let Some(room) = self.rooms.get_mut(&code) else { return };
        let Some(seat) = seat_of(room, id) else { return };
        if seat == 0 {
            self.close_room(&code, "host");
            return;
        }
        room.seats[seat] = None;
        if room.seats.iter().all(|s| s.is_none()) {
            self.rooms.remove(&code);
            info!("комната {code} пуста — закрыта");
            return;
        }
        broadcast_roster(&self.conns, room);
        let online = room.seats.iter().flatten().count();
        info!("комната {code}: игрок {} вышел ({online} на связи)", seat + 1);
    }

    /// Комната закрыта: всем — closed { reason } и закрытие соединения (1001),
    /// как closeRoom в прежнем сервере (хосту — тоже, включая инициатора).
    fn close_room(&mut self, code: &str, reason: &str) {
        let Some(room) = self.rooms.remove(code) else { return };
        for id in room.seats.iter().flatten().copied().collect::<Vec<_>>() {
            self.room_of.remove(&id);
            send(&self.conns, id, json!({ "t": "closed", "reason": reason }));
            send_close(&self.conns, id, 1001, "room closed");
        }
        info!("комната {code} закрыта ({reason})");
    }

    /// Игрок выходит из очереди подбора (если был в ней).
    pub fn unmatch(&mut self, id: u64) {
        if let Some(at) = self.queue.iter().position(|q| q.id == id) {
            self.queue.remove(at);
        }
    }

    /// match { name }: встать в очередь подбора игры.
    pub fn match_make(&mut self, id: u64, name: Option<&Value>) {
        self.unmatch(id);
        if self.room_of.contains_key(&id) {
            self.leave(id);
        }
        self.queue.push(Queued { id, match_name: clean_name(name, Some("Игрок")) });
        info!("подбор игры: в очереди {}", self.queue.len());
        self.match_tick();
    }

    /// Подбор игры: собирает комнату из очереди (первый в очереди — хост).
    fn match_tick(&mut self) {
        if self.queue.len() < 2 {
            return;
        }
        let count = self.queue.len().min(MAX_PLAYERS);
        let picked: Vec<Queued> = self.queue.drain(..count).collect();
        let code = self.new_code();
        let mut seats = vec![None; MAX_PLAYERS];
        let mut names = vec![String::new(); MAX_PLAYERS];
        for (i, q) in picked.iter().enumerate() {
            let fallback = format!("Игрок {}", i + 1);
            names[i] = clean_str(q.match_name.as_deref(), Some(&fallback)).unwrap_or(fallback);
            seats[i] = Some(q.id);
        }
        for (i, q) in picked.iter().enumerate() {
            self.room_of.insert(q.id, code.clone());
            let t = if i == 0 { "opened" } else { "joined" };
            send(&self.conns, q.id, json!({ "t": t, "code": code, "seat": i }));
        }
        self.rooms.insert(code.clone(), Room {
            code: code.clone(),
            seats,
            names,
            started: false,
            count: 0,
            last_state: None,
        });
        if let Some(room) = self.rooms.get(&code) {
            broadcast_roster(&self.conns, room);
        }
        info!("подбор игры: комната {code} собрана из {count} игроков");
    }

    /// create { name } — открыть комнату (хост, seat 0).
    pub fn create(&mut self, id: u64, name: Option<&Value>) {
        self.unmatch(id);
        if self.room_of.contains_key(&id) {
            self.leave(id);
        }
        let name = clean_name(name, Some("Хост")).unwrap_or_else(|| "Хост".to_string());
        let code = self.new_code();
        let mut seats = vec![None; MAX_PLAYERS];
        seats[0] = Some(id);
        let mut names = vec![String::new(); MAX_PLAYERS];
        names[0] = name.clone();
        self.rooms.insert(code.clone(), Room {
            code: code.clone(),
            seats,
            names,
            started: false,
            count: 0,
            last_state: None,
        });
        self.room_of.insert(id, code.clone());
        send(&self.conns, id, json!({ "t": "opened", "code": code, "seat": 0 }));
        if let Some(room) = self.rooms.get(&code) {
            broadcast_roster(&self.conns, room);
        }
        info!("комната {code} открыта (хост: {name})");
    }

    /// join { code, name } — войти по коду: joined { code, seat } | fail { reason }.
    pub fn join(&mut self, id: u64, code: &str, name: Option<&Value>) {
        self.unmatch(id);
        if self.room_of.contains_key(&id) {
            self.leave(id);
        }
        let code = code.trim().to_uppercase();
        let Some(room) = self.rooms.get_mut(&code) else {
            send(&self.conns, id, json!({ "t": "fail", "reason": "no-room" }));
            return;
        };
        let Some(name) = clean_name(name, None) else {
            send(&self.conns, id, json!({ "t": "fail", "reason": "bad-name" }));
            return;
        };
        // Возвращающийся игрок занимает своё место по имени, иначе — первое свободное.
        let mut seat = room.seats.iter().zip(&room.names).position(|(s, n)| s.is_none() && *n == name);
        if seat.is_none() {
            seat = room.seats.iter().position(|s| s.is_none());
        }
        let Some(seat) = seat else {
            send(&self.conns, id, json!({ "t": "fail", "reason": "full" }));
            return;
        };
        room.seats[seat] = Some(id);
        room.names[seat] = name.clone();
        self.room_of.insert(id, room.code.clone());
        send(&self.conns, id, json!({ "t": "joined", "code": room.code, "seat": seat }));
        if let Some(state) = room.last_state.clone() {
            send(&self.conns, id, json!({ "t": "state", "s": state }));
        }
        broadcast_roster(&self.conns, room);
        let online = room.seats.iter().flatten().count();
        info!("комната {}: игрок {} ({name}) вошёл ({online} на связи)", room.code, seat + 1);
    }

    /// rename { name } — сменить своё имя в комнате (в лобби или посреди партии).
    /// Успех — новый roster всем; отказ — fail { reason: bad-name | name-taken }.
    pub fn rename(&mut self, id: u64, name: Option<&Value>) {
        let Some(code) = self.room_of.get(&id).cloned() else { return };
        let Some(room) = self.rooms.get_mut(&code) else { return };
        let Some(seat) = seat_of(room, id) else { return };
        let Some(name) = clean_name(name, None) else {
            send(&self.conns, id, json!({ "t": "fail", "reason": "bad-name" }));
            return;
        };
        // Имена отключившихся тоже заняты: по имени игрок возвращается на своё место.
        let wanted = name.to_lowercase();
        if room.names.iter().enumerate().any(|(i, n)| i != seat && n.to_lowercase() == wanted) {
            send(&self.conns, id, json!({ "t": "fail", "reason": "name-taken" }));
            return;
        }
        room.names[seat] = name.clone();
        broadcast_roster(&self.conns, room);
        info!("комната {code}: игрок {} теперь {name}", seat + 1);
    }

    /// start { names } — хост: начать игру для 2..6 игроков; started { names, count } всем.
    pub fn start(&mut self, id: u64, names: Option<&Value>) {
        let Some(code) = self.room_of.get(&id).cloned() else { return };
        let Some(room) = self.rooms.get_mut(&code) else { return };
        if seat_of(room, id) != Some(0) {
            return;
        }
        let raw: Vec<Value> = match names {
            Some(Value::Array(list)) => list.iter().take(MAX_PLAYERS).cloned().collect(),
            _ => Vec::new(),
        };
        let cleaned: Vec<String> = raw
            .iter()
            .enumerate()
            .map(|(i, n)| {
                let fallback = if room.names[i].is_empty() {
                    format!("Игрок {}", i + 1)
                } else {
                    room.names[i].clone()
                };
                clean_name(Some(n), Some(&fallback)).unwrap_or(fallback)
            })
            .collect();
        if cleaned.len() < 2 {
            send(&self.conns, id, json!({ "t": "fail", "reason": "bad-names" }));
            return;
        }
        for (i, name) in cleaned.iter().enumerate() {
            room.names[i] = name.clone();
        }
        room.started = true;
        room.count = cleaned.len();
        broadcast(&self.conns, room, json!({ "t": "started", "names": cleaned, "count": cleaned.len() }));
        broadcast_roster(&self.conns, room);
        info!("комната {code}: игра начата для {} игроков", cleaned.len());
    }

    /// reset {} — хост: вернуться в меню (состав комнаты и снимок состояния сохраняются).
    pub fn reset(&mut self, id: u64) {
        let Some(code) = self.room_of.get(&id).cloned() else { return };
        let Some(room) = self.rooms.get_mut(&code) else { return };
        if seat_of(room, id) != Some(0) {
            return;
        }
        room.started = false;
        room.count = 0;
        broadcast_roster(&self.conns, room);
    }

    /// state { s } — хост: снимок состояния; кэшируется и раздаётся остальным.
    pub fn state(&mut self, id: u64, s: Option<&Value>) {
        let Some(code) = self.room_of.get(&id).cloned() else { return };
        let Some(room) = self.rooms.get_mut(&code) else { return };
        if seat_of(room, id) != Some(0) {
            return;
        }
        // typeof msg.s !== 'object' в node: объект или массив, но не null.
        let Some(state) = s else { return };
        if !matches!(state, Value::Object(_) | Value::Array(_)) {
            return;
        }
        room.last_state = Some(state.clone());
        let msg = json!({ "t": "state", "s": state });
        for seat_id in room.seats.iter().flatten().copied().collect::<Vec<_>>() {
            if seat_id != id {
                send(&self.conns, seat_id, msg.clone());
            }
        }
    }

    /// intent { k, v } — намерение игрока (action/modal/build/sell/mort/unmort/trade) → хосту.
    pub fn intent(&mut self, id: u64, k: Option<&Value>, v: Option<&Value>) {
        let Some(code) = self.room_of.get(&id).cloned() else { return };
        let Some(room) = self.rooms.get_mut(&code) else { return };
        let Some(seat) = seat_of(room, id) else { return };
        if seat == 0 || !room.started || seat >= room.count {
            return;
        }
        let Some(Value::String(k)) = k else { return };
        let Some(host) = room.seats[0] else { return };
        let v = v.cloned().unwrap_or(Value::Null);
        send(&self.conns, host, json!({ "t": "intent", "from": seat, "k": k, "v": v }));
    }
}
