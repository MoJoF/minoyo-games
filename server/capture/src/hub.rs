//! Комнаты и лобби. Здесь нет сети: только состояние и рассылка в очереди игроков,
//! поэтому логику можно проверить тестами (внизу файла).

use std::collections::hash_map::RandomState;
use std::collections::HashMap;
use std::hash::{BuildHasher, Hasher};
use std::time::{Duration, Instant};

use axum::body::Bytes;
use axum::extract::ws::{Message, Utf8Bytes};
use serde_json::json;
use tokio::sync::mpsc;
use tracing::info;

pub const MAX_PLAYERS: u8 = 20; // свободный бой — до 20 человек (capture/js/couch.js, MAX_HUMANS)
pub const MIN_SEATS: u8 = 2;
pub const DEFAULT_SEATS: u8 = 4; // кампания — отряд из 4 танков
pub const MAX_TEAMS: u8 = 4; // «Флаги на четверых»
pub const MAX_SETTINGS_BYTES: usize = 4096;
pub const MAX_NAME_CHARS: usize = 16;
pub const ROOM_CODE_LEN: usize = 5;
// Без похожих символов (0/O, 1/I/L), чтобы код легко продиктовать
const ROOM_ALPHABET: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/// Сколько место ждёт игрока после обрыва связи (телефон сменил сеть, заснул экран).
pub const RECONNECT_GRACE: Duration = Duration::from_secs(30);

pub type Tx = mpsc::Sender<Message>;
pub type Fail = (&'static str, &'static str);

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Phase {
    Lobby,
    Playing,
}

impl Phase {
    fn as_str(self) -> &'static str {
        match self {
            Phase::Lobby => "lobby",
            Phase::Playing => "playing",
        }
    }
}

/// Живое подключение игрока: номер подключения и очередь исходящих.
pub struct Conn {
    pub cid: u64,
    pub tx: Tx,
}

pub struct Player {
    /// Номер игрока в комнате, 1..=MAX_PLAYERS. По нему адресуются сообщения.
    pub id: u8,
    pub name: String,
    pub team: u8,
    pub ready: bool,
    /// Секрет для возврата на своё место после обрыва.
    pub token: String,
    pub conn: Option<Conn>,
    pub away_since: Option<Instant>,
}

pub struct Room {
    pub host: u8,
    pub seats: u8,
    pub phase: Phase,
    /// Настройки лобби от хоста (режим, миссия, места ботов…) — JSON, сервер его не разбирает.
    pub settings: String,
    /// Сколько команд в выбранном режиме (0 — команд нет: кампания, «каждый за себя»).
    pub teams: u8,
    /// Ботов в каждой команде (их ставит хост) — тоже участники, считаются при выборе команды «поровну».
    pub bots: Vec<u8>,
    pub players: Vec<Player>, // в порядке входа: следующий хост — первый в списке
}

impl Room {
    /// Игроков в каждой команде; except — не считать этого игрока (он сам выбирает, куда идти).
    fn team_counts(&self, except: Option<u8>) -> Vec<usize> {
        let mut counts: Vec<usize> = (0..self.teams.max(1) as usize)
            .map(|team| self.bots.get(team).copied().unwrap_or(0) as usize)
            .collect();
        for p in &self.players {
            if Some(p.id) != except {
                if let Some(count) = counts.get_mut(p.team as usize) {
                    *count += 1;
                }
            }
        }
        counts
    }

    /// Команда, где меньше всех игроков (при равенстве — первая).
    fn smallest_team(&self, except: Option<u8>) -> u8 {
        let counts = self.team_counts(except);
        let min = counts.iter().copied().min().unwrap_or(0);
        counts.iter().position(|c| *c == min).unwrap_or(0) as u8
    }

    /// Поровну: нельзя идти в команду, где игроков больше всех (если команды не равны).
    fn team_open(&self, team: u8, player: u8) -> bool {
        let counts = self.team_counts(Some(player));
        let Some(count) = counts.get(team as usize).copied() else { return false };
        let max = counts.iter().copied().max().unwrap_or(0);
        let min = counts.iter().copied().min().unwrap_or(0);
        count < max || max == min
    }

    fn player(&self, id: u8) -> Option<&Player> {
        self.players.iter().find(|p| p.id == id)
    }

    fn player_mut(&mut self, id: u8) -> Option<&mut Player> {
        self.players.iter_mut().find(|p| p.id == id)
    }
}

/// Отправить в очередь игрока. Очередь переполнена — он не успевает читать: закрываем ему соединение.
fn deliver(player: &Player, msg: Message) {
    if let Some(conn) = &player.conn {
        if conn.tx.try_send(msg).is_err() {
            let _ = conn.tx.try_send(Message::Close(None));
        }
    }
}

fn text(value: serde_json::Value) -> Message {
    Message::Text(value.to_string().into())
}

pub fn error_msg(code: &str, text_: &str) -> Message {
    text(json!({ "t": "error", "code": code, "text": text_ }))
}

pub fn clean_name(raw: &str, fallback: u8) -> String {
    let name: String = raw
        .chars()
        .filter(|c| !c.is_control() && *c != '<' && *c != '>')
        .collect::<String>()
        .trim()
        .chars()
        .take(MAX_NAME_CHARS)
        .collect();
    if name.is_empty() {
        format!("Игрок {fallback}")
    } else {
        name
    }
}

#[derive(Default)]
pub struct Hub {
    pub rooms: HashMap<String, Room>,
    /// Подключение → (код комнаты, номер игрока).
    pub seat_of: HashMap<u64, (String, u8)>,
    random: Option<RandomState>,
    counter: u64,
}

impl Hub {
    pub fn new() -> Self {
        Hub { random: Some(RandomState::new()), ..Default::default() }
    }

    /// Случайное число. RandomState берёт ключи у ОС, так что токены не угадать по времени.
    fn next_random(&mut self) -> u64 {
        self.counter += 1;
        let mut hasher = self.random.get_or_insert_with(RandomState::new).build_hasher();
        hasher.write_u64(self.counter);
        hasher.finish()
    }

    fn new_code(&mut self) -> String {
        loop {
            let mut value = self.next_random();
            let code: String = (0..ROOM_CODE_LEN)
                .map(|_| {
                    let c = ROOM_ALPHABET[(value % ROOM_ALPHABET.len() as u64) as usize] as char;
                    value /= ROOM_ALPHABET.len() as u64;
                    c
                })
                .collect();
            if !self.rooms.contains_key(&code) {
                return code;
            }
        }
    }

    fn new_token(&mut self) -> String {
        format!("{:016x}{:016x}", self.next_random(), self.next_random())
    }

    pub fn players_total(&self) -> usize {
        self.rooms.values().map(|r| r.players.len()).sum()
    }

    /// Состояние комнаты каждому игроку (у каждого свои "you" и "token").
    pub fn broadcast_room(&self, code: &str) {
        let Some(room) = self.rooms.get(code) else { return };
        let players: Vec<_> = room
            .players
            .iter()
            .map(|p| json!({ "id": p.id, "name": p.name, "team": p.team, "ready": p.ready, "away": p.conn.is_none() }))
            .collect();
        let settings: serde_json::Value = serde_json::from_str(&room.settings).unwrap_or(json!({}));
        for p in &room.players {
            deliver(
                p,
                text(json!({
                    "t": "room", "room": code, "you": p.id, "token": p.token, "host": room.host,
                    "phase": room.phase.as_str(), "seats": room.seats, "max": MAX_PLAYERS, "teams": room.teams, "bots": room.bots,
                    "settings": settings, "players": players
                })),
            );
        }
    }

    fn seat(&self, cid: u64) -> Option<(String, u8)> {
        self.seat_of.get(&cid).cloned()
    }

    /// Создать комнату; создатель — хост и игрок №1.
    pub fn create(&mut self, cid: u64, tx: Tx, name: &str, seats: Option<u8>, settings: Option<&str>) -> String {
        self.leave(cid);
        let code = self.new_code();
        let token = self.new_token();
        let seats = seats.unwrap_or(DEFAULT_SEATS).clamp(MIN_SEATS, MAX_PLAYERS);
        let settings = settings.filter(|s| s.len() <= MAX_SETTINGS_BYTES).unwrap_or("{}").to_string();
        let player = Player {
            id: 1,
            name: clean_name(name, 1),
            team: 0,
            ready: false,
            token,
            conn: Some(Conn { cid, tx }),
            away_since: None,
        };
        info!(room = %code, name = %player.name, seats, "комната создана");
        self.rooms.insert(code.clone(), Room { host: 1, seats, phase: Phase::Lobby, settings, teams: 2, bots: Vec::new(), players: vec![player] });
        self.seat_of.insert(cid, (code.clone(), 1));
        self.broadcast_room(&code);
        code
    }

    /// Войти по коду. С токеном своего места — вернуться на него после обрыва.
    pub fn join(&mut self, cid: u64, tx: Tx, code: &str, name: &str, token: Option<&str>) -> Result<(), Fail> {
        if let Some((current, _)) = self.seat(cid) {
            if current == code {
                return Ok(());
            }
        }
        if !self.rooms.contains_key(code) {
            return Err(("not_found", "Комната не найдена. Проверь код."));
        }
        // Возврат на своё место
        if let Some(token) = token.filter(|t| !t.is_empty()) {
            let room = self.rooms.get_mut(code).expect("проверено выше");
            if let Some(player) = room.players.iter_mut().find(|p| p.token == token) {
                let id = player.id;
                if let Some(old) = player.conn.take() {
                    let _ = old.tx.try_send(Message::Close(None));
                    self.seat_of.remove(&old.cid);
                }
                let player = self.rooms.get_mut(code).and_then(|r| r.player_mut(id)).expect("игрок есть");
                player.conn = Some(Conn { cid, tx });
                player.away_since = None;
                self.leave(cid);
                self.seat_of.insert(cid, (code.to_string(), id));
                info!(room = %code, player = id, "игрок вернулся");
                self.broadcast_room(code);
                return Ok(());
            }
        }
        let room = self.rooms.get(code).expect("проверено выше");
        if room.players.len() >= room.seats as usize {
            return Err(("full", "В комнате нет свободных мест."));
        }
        self.leave(cid);
        let token = self.new_token();
        let room = self.rooms.get_mut(code).expect("проверено выше");
        let id = (1..=MAX_PLAYERS).find(|id| room.player(*id).is_none()).expect("мест хватает");
        // Новичок — в команду, где меньше игроков (потом может сменить сам).
        let team = room.smallest_team(None);
        room.players.push(Player {
            id,
            name: clean_name(name, id),
            team,
            ready: false,
            token,
            conn: Some(Conn { cid, tx }),
            away_since: None,
        });
        self.seat_of.insert(cid, (code.to_string(), id));
        info!(room = %code, player = id, "игрок вошёл");
        self.broadcast_room(code);
        Ok(())
    }

    /// Обрыв связи: место держим RECONNECT_GRACE, потом sweep() его освобождает.
    pub fn disconnect(&mut self, cid: u64) {
        let Some((code, id)) = self.seat_of.remove(&cid) else { return };
        let Some(room) = self.rooms.get_mut(&code) else { return };
        let Some(player) = room.player_mut(id) else { return };
        if player.conn.as_ref().is_some_and(|c| c.cid == cid) {
            player.conn = None;
            player.away_since = Some(Instant::now());
            info!(room = %code, player = id, "связь потеряна, место ждёт");
            self.broadcast_room(&code);
        }
    }

    /// Выйти из комнаты сознательно.
    pub fn leave(&mut self, cid: u64) {
        let Some((code, id)) = self.seat_of.remove(&cid) else { return };
        self.remove_player(&code, id);
    }

    fn remove_player(&mut self, code: &str, id: u8) {
        let Some(room) = self.rooms.get_mut(code) else { return };
        if let Some(player) = room.player(id) {
            if let Some(conn) = &player.conn {
                self.seat_of.remove(&conn.cid);
            }
        }
        room.players.retain(|p| p.id != id);
        if room.players.iter().all(|p| p.conn.is_none()) {
            // Никого на связи — закрываем, даже если кто-то ещё «ждёт»
            for p in &room.players {
                if let Some(conn) = &p.conn {
                    self.seat_of.remove(&conn.cid);
                }
            }
            self.rooms.remove(code);
            info!(room = %code, "комната закрыта");
            return;
        }
        if room.host == id {
            // Новый хост — первый, кто на связи. Игру вёл браузер ушедшего хоста, так что бой окончен.
            room.host = room.players.iter().find(|p| p.conn.is_some()).map(|p| p.id).unwrap_or(room.players[0].id);
            if room.phase == Phase::Playing {
                room.phase = Phase::Lobby;
                for p in &mut room.players {
                    p.ready = false;
                }
                for p in &room.players {
                    deliver(p, text(json!({ "t": "end", "reason": "host_left" })));
                }
            }
            info!(room = %code, host = room.host, "новый хост");
        }
        self.broadcast_room(code);
    }

    /// Освободить места тех, кто не вернулся вовремя.
    pub fn sweep(&mut self, now: Instant) {
        let expired: Vec<(String, u8)> = self
            .rooms
            .iter()
            .flat_map(|(code, room)| {
                room.players
                    .iter()
                    .filter(|p| p.away_since.is_some_and(|t| now.duration_since(t) >= RECONNECT_GRACE))
                    .map(move |p| (code.clone(), p.id))
            })
            .collect();
        for (code, id) in expired {
            info!(room = %code, player = id, "место освобождено: не вернулся");
            self.remove_player(&code, id);
        }
    }

    fn host_room(&mut self, cid: u64) -> Result<(String, &mut Room), Fail> {
        let (code, id) = self.seat(cid).ok_or(("no_room", "Ты не в комнате."))?;
        let room = self.rooms.get_mut(&code).ok_or(("no_room", "Ты не в комнате."))?;
        if room.host != id {
            return Err(("not_host", "Это может только хост."));
        }
        Ok((code, room))
    }

    /// Хост меняет лобби: число мест и/или настройки.
    pub fn set_lobby(
        &mut self,
        cid: u64,
        seats: Option<u8>,
        teams: Option<u8>,
        bots: Option<Vec<u8>>,
        settings: Option<&str>,
    ) -> Result<(), Fail> {
        let (code, room) = self.host_room(cid)?;
        if let Some(bots) = bots {
            room.bots = bots.into_iter().take(MAX_TEAMS as usize).map(|n| n.min(MAX_PLAYERS)).collect();
        }
        if let Some(teams) = teams {
            let teams = teams.min(MAX_TEAMS);
            if teams != room.teams {
                room.teams = teams;
                // Команды пропали (режим сменился) — игроков оттуда в самые маленькие из оставшихся.
                let ids: Vec<u8> = room.players.iter().filter(|p| p.team >= teams.max(1)).map(|p| p.id).collect();
                for id in ids {
                    let team = room.smallest_team(Some(id));
                    if let Some(player) = room.player_mut(id) {
                        player.team = team;
                        player.ready = false;
                    }
                }
            }
        }
        if let Some(settings) = settings {
            if settings.len() > MAX_SETTINGS_BYTES {
                return Err(("too_big", "Слишком большие настройки."));
            }
            room.settings = settings.to_string();
        }
        if let Some(seats) = seats {
            let taken = room.players.len() as u8;
            room.seats = seats.clamp(MIN_SEATS.max(taken), MAX_PLAYERS);
        }
        self.broadcast_room(&code);
        Ok(())
    }

    /// Сменить команду: себе, хост — любому. Можно и во время боя — для следующего боя.
    /// Только поровну: в команду, где игроков больше всех, не пускаем.
    pub fn set_team(&mut self, cid: u64, team: u8, target: Option<u8>) -> Result<(), Fail> {
        let (code, id) = self.seat(cid).ok_or(("no_room", "Ты не в комнате."))?;
        let room = self.rooms.get_mut(&code).ok_or(("no_room", "Ты не в комнате."))?;
        let target = target.unwrap_or(id);
        if target != id && room.host != id {
            return Err(("not_host", "Чужую команду меняет только хост."));
        }
        if room.teams == 0 || team >= room.teams {
            return Err(("bad_request", "Нет такой команды."));
        }
        let current = room.player(target).ok_or(("not_found", "Нет такого игрока."))?.team;
        if current == team {
            return Ok(());
        }
        if !room.team_open(team, target) {
            return Err(("team_full", "В этой команде игроков больше, чем в других. Выбери другую."));
        }
        let player = room.player_mut(target).ok_or(("not_found", "Нет такого игрока."))?;
        player.team = team;
        player.ready = false;
        self.broadcast_room(&code);
        Ok(())
    }

    pub fn set_ready(&mut self, cid: u64, ready: bool) -> Result<(), Fail> {
        let (code, id) = self.seat(cid).ok_or(("no_room", "Ты не в комнате."))?;
        let room = self.rooms.get_mut(&code).ok_or(("no_room", "Ты не в комнате."))?;
        // И в лобби, и между миссиями (на экране итогов) — бой всё равно ждёт готовности.
        if let Some(player) = room.player_mut(id) {
            player.ready = ready;
        }
        self.broadcast_room(&code);
        Ok(())
    }

    /// Сменить своё имя в комнате.
    pub fn set_name(&mut self, cid: u64, name: &str) -> Result<(), Fail> {
        let (code, id) = self.seat(cid).ok_or(("no_room", "Ты не в комнате."))?;
        let room = self.rooms.get_mut(&code).ok_or(("no_room", "Ты не в комнате."))?;
        if let Some(player) = room.player_mut(id) {
            player.name = clean_name(name, id);
        }
        self.broadcast_room(&code);
        Ok(())
    }

    pub fn kick(&mut self, cid: u64, target: u8) -> Result<(), Fail> {
        let (code, room) = self.host_room(cid)?;
        if target == room.host {
            return Err(("bad_request", "Себя выгнать нельзя."));
        }
        let player = room.player(target).ok_or(("not_found", "Нет такого игрока."))?;
        deliver(player, text(json!({ "t": "left", "reason": "kicked" })));
        info!(room = %code, player = target, "игрока выгнали");
        self.remove_player(&code, target);
        Ok(())
    }

    /// Хост начинает бой (или сразу следующий: «Следующая миссия», «Ещё раз»).
    /// Только когда все гости на связи нажали «Я готов»; с началом боя готовность сбрасывается.
    /// Всем — общее зерно случайности, чтобы карты и боты совпали.
    pub fn start(&mut self, cid: u64) -> Result<(), Fail> {
        let seed = (self.next_random() >> 32) as u32;
        let (code, room) = self.host_room(cid)?;
        let host = room.host;
        if room.players.iter().any(|p| p.id != host && p.conn.is_some() && !p.ready) {
            return Err(("not_ready", "Не все игроки готовы."));
        }
        room.phase = Phase::Playing;
        for p in &mut room.players {
            p.ready = false;
        }
        for p in &room.players {
            deliver(p, text(json!({ "t": "start", "seed": seed })));
        }
        info!(room = %code, players = room.players.len(), "бой начался");
        self.broadcast_room(&code);
        Ok(())
    }

    /// Хост закончил бой — все снова в лобби.
    pub fn end(&mut self, cid: u64) -> Result<(), Fail> {
        let (code, room) = self.host_room(cid)?;
        room.phase = Phase::Lobby;
        for p in &mut room.players {
            p.ready = false;
        }
        for p in &room.players {
            deliver(p, text(json!({ "t": "end", "reason": "host" })));
        }
        self.broadcast_room(&code);
        Ok(())
    }

    /// Кому отправить: хост — всем или одному (to), гость — только хосту.
    fn targets(room: &Room, from: u8, to: Option<u8>) -> Vec<&Player> {
        let is_host = room.host == from;
        room.players
            .iter()
            .filter(|p| p.id != from && if is_host { to.is_none_or(|to| to == p.id) } else { p.id == room.host })
            .collect()
    }

    /// Переслать JSON-сообщение игры как есть.
    pub fn relay_text(&self, cid: u64, to: Option<u8>, data: &str) {
        let Some((code, from)) = self.seat_of.get(&cid) else { return };
        let Some(room) = self.rooms.get(code) else { return };
        let out: Utf8Bytes = format!(r#"{{"t":"msg","from":{from},"d":{data}}}"#).into();
        for p in Self::targets(room, *from, to) {
            deliver(p, Message::Text(out.clone()));
        }
    }

    /// Переслать двоичный кадр: на входе [кому][данные] (0 — всем), на выходе [от кого][данные].
    pub fn relay_binary(&self, cid: u64, frame: &[u8]) {
        let Some((&to, payload)) = frame.split_first() else { return };
        let Some((code, from)) = self.seat_of.get(&cid) else { return };
        let Some(room) = self.rooms.get(code) else { return };
        let mut out = Vec::with_capacity(frame.len());
        out.push(*from);
        out.extend_from_slice(payload);
        let out = Bytes::from(out);
        let to = if to == 0 { None } else { Some(to) };
        for p in Self::targets(room, *from, to) {
            deliver(p, Message::Binary(out.clone()));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn conn() -> (Tx, mpsc::Receiver<Message>) {
        mpsc::channel(64)
    }

    /// Все текстовые сообщения из очереди как JSON.
    fn drain(rx: &mut mpsc::Receiver<Message>) -> Vec<serde_json::Value> {
        let mut out = Vec::new();
        while let Ok(msg) = rx.try_recv() {
            if let Message::Text(t) = msg {
                out.push(serde_json::from_str(t.as_str()).unwrap());
            }
        }
        out
    }

    fn last_room(rx: &mut mpsc::Receiver<Message>) -> serde_json::Value {
        drain(rx).into_iter().rfind(|m| m["t"] == "room").expect("есть сообщение room")
    }

    #[test]
    fn create_and_join() {
        let mut hub = Hub::new();
        let (tx1, mut rx1) = conn();
        let (tx2, mut rx2) = conn();
        let code = hub.create(1, tx1, "Искра", Some(4), Some(r#"{"mode":"campaign","mission":"forest-2"}"#));
        assert_eq!(code.len(), ROOM_CODE_LEN);
        hub.join(2, tx2, &code, "Ёж", None).unwrap();
        let room = last_room(&mut rx1);
        assert_eq!(room["players"].as_array().unwrap().len(), 2);
        assert_eq!(room["host"], 1);
        assert_eq!(room["settings"]["mission"], "forest-2");
        let room2 = last_room(&mut rx2);
        assert_eq!(room2["you"], 2);
        assert_eq!(room2["players"][1]["team"], 1, "новичок уходит в меньшую команду");
    }

    #[test]
    fn full_room_and_wrong_code() {
        let mut hub = Hub::new();
        let (tx, _rx) = conn();
        let code = hub.create(1, tx, "А", Some(2), None);
        let (tx2, _rx2) = conn();
        hub.join(2, tx2, &code, "Б", None).unwrap();
        let (tx3, _rx3) = conn();
        assert_eq!(hub.join(3, tx3.clone(), &code, "В", None).unwrap_err().0, "full");
        assert_eq!(hub.join(3, tx3, "ZZZZZ", "В", None).unwrap_err().0, "not_found");
    }

    #[test]
    fn reconnect_with_token_keeps_seat() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        let (tx2, mut rx2) = conn();
        let code = hub.create(1, tx1, "Хост", None, None);
        hub.join(2, tx2, &code, "Гость", None).unwrap();
        let token = last_room(&mut rx2)["token"].as_str().unwrap().to_string();
        hub.disconnect(2);
        assert!(hub.rooms[&code].players[1].conn.is_none());
        let (tx3, mut rx3) = conn();
        hub.join(3, tx3, &code, "Гость", Some(&token)).unwrap();
        let room = last_room(&mut rx3);
        assert_eq!(room["you"], 2, "вернулся на своё место");
        assert_eq!(room["players"].as_array().unwrap().len(), 2);
        assert_eq!(room["players"][1]["away"], false);
    }

    #[test]
    fn sweep_frees_seat_after_grace() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        let (tx2, _rx2) = conn();
        let code = hub.create(1, tx1, "Хост", None, None);
        hub.join(2, tx2, &code, "Гость", None).unwrap();
        hub.disconnect(2);
        hub.sweep(Instant::now());
        assert_eq!(hub.rooms[&code].players.len(), 2, "рано");
        hub.sweep(Instant::now() + RECONNECT_GRACE);
        assert_eq!(hub.rooms[&code].players.len(), 1);
    }

    #[test]
    fn host_leaves_mid_game() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        let (tx2, mut rx2) = conn();
        let code = hub.create(1, tx1, "Хост", None, None);
        hub.join(2, tx2, &code, "Гость", None).unwrap();
        hub.set_ready(2, true).unwrap();
        hub.start(1).unwrap();
        hub.leave(1);
        let messages = drain(&mut rx2);
        assert!(messages.iter().any(|m| m["t"] == "start"));
        assert!(messages.iter().any(|m| m["t"] == "end" && m["reason"] == "host_left"));
        let room = messages.iter().rfind(|m| m["t"] == "room").unwrap();
        assert_eq!(room["host"], 2);
        assert_eq!(room["phase"], "lobby");
    }

    #[test]
    fn host_can_restart_while_playing() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        let (tx2, mut rx2) = conn();
        let code = hub.create(1, tx1, "Хост", None, None);
        hub.join(2, tx2, &code, "Гость", None).unwrap();
        assert_eq!(hub.start(1).unwrap_err().0, "not_ready", "гость ещё не готов");
        hub.set_ready(2, true).unwrap();
        hub.start(1).unwrap();
        assert!(!hub.rooms[&code].players[1].ready, "готовность сбрасывается со стартом");
        assert_eq!(hub.start(1).unwrap_err().0, "not_ready", "следующая миссия тоже ждёт готовности");
        hub.set_ready(2, true).unwrap();
        hub.start(1).unwrap();
        let starts = drain(&mut rx2).into_iter().filter(|m| m["t"] == "start").count();
        assert_eq!(starts, 2);
    }

    #[test]
    fn twenty_players_fit() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        // Просят больше, чем можно, — мест ровно MAX_PLAYERS
        let code = hub.create(1, tx1, "Хост", Some(99), None);
        hub.set_lobby(1, None, Some(2), None, None).unwrap();
        let mut rxs = Vec::new();
        for cid in 2..=u64::from(MAX_PLAYERS) {
            let (tx, rx) = conn();
            rxs.push(rx);
            hub.join(cid, tx, &code, "Игрок", None).unwrap();
        }
        let room = &hub.rooms[&code];
        assert_eq!(room.players.len(), 20);
        assert_eq!(room.team_counts(None), vec![10, 10]);
        let mut ids: Vec<u8> = room.players.iter().map(|p| p.id).collect();
        ids.sort_unstable();
        assert_eq!(ids, (1..=20).collect::<Vec<u8>>(), "номера не повторяются");
        let (tx, _rx) = conn();
        assert_eq!(hub.join(21, tx, &code, "Лишний", None).unwrap_err().0, "full");
    }

    #[test]
    fn teams_stay_even() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        let code = hub.create(1, tx1, "Хост", Some(8), None);
        hub.set_lobby(1, None, Some(3), None, None).unwrap();
        let mut rxs = Vec::new();
        for cid in 2..=8u64 {
            let (tx, rx) = conn();
            rxs.push(rx);
            hub.join(cid, tx, &code, "Игрок", None).unwrap();
        }
        let counts = hub.rooms[&code].team_counts(None);
        assert_eq!(counts, vec![3, 3, 2], "новички расходятся поровну");
        // 5 / 3 / 0 (не считая того, кто выбирает): в самую большую нельзя, в остальные можно
        let room = hub.rooms.get_mut(&code).unwrap();
        for (index, p) in room.players.iter_mut().enumerate() {
            p.team = if index < 5 { 0 } else if index < 7 { 1 } else { 2 };
        }
        let last = room.players[7].id;
        assert!(!room.team_open(0, last));
        assert!(room.team_open(1, last));
        assert!(room.team_open(2, last));
        // Режим на 2 команды: игроки из третьей уходят в меньшую
        hub.set_lobby(1, None, Some(2), None, None).unwrap();
        assert!(hub.rooms[&code].players.iter().all(|p| p.team < 2));
        assert_eq!(hub.set_team(1, 2, None).unwrap_err().0, "bad_request");
    }

    #[test]
    fn bots_count_as_team_members() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        let (tx2, _rx2) = conn();
        let (tx3, _rx3) = conn();
        let code = hub.create(1, tx1, "Хост", Some(8), None);
        // Хост в синих, у синих ещё 2 бота: 3 против 0
        hub.set_lobby(1, None, Some(2), Some(vec![2, 0]), None).unwrap();
        hub.join(2, tx2, &code, "Гость", None).unwrap();
        assert_eq!(hub.rooms[&code].players[1].team, 1, "новичок — к красным, там участников меньше");
        assert_eq!(hub.set_team(2, 0, None).unwrap_err().0, "team_full");
        // Хост добавил красным 3 бота: синих 3, красных 4 (с гостем) — гость может к синим
        hub.set_lobby(1, None, None, Some(vec![2, 3]), None).unwrap();
        hub.set_team(2, 0, None).unwrap();
        hub.join(3, tx3, &code, "Третий", None).unwrap();
        assert_eq!(hub.rooms[&code].players[2].team, 1, "4 против 3 — третий к красным");
        hub.set_name(3, "  Новое имя  ").unwrap();
        assert_eq!(hub.rooms[&code].players[2].name, "Новое имя");
    }

    #[test]
    fn last_player_gone_closes_room() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        let code = hub.create(1, tx1, "Хост", None, None);
        hub.leave(1);
        assert!(!hub.rooms.contains_key(&code));
    }

    #[test]
    fn only_host_controls_lobby() {
        let mut hub = Hub::new();
        let (tx1, _rx1) = conn();
        let (tx2, _rx2) = conn();
        let code = hub.create(1, tx1, "Хост", None, None);
        hub.join(2, tx2, &code, "Гость", None).unwrap();
        assert_eq!(hub.start(2).unwrap_err().0, "not_host");
        assert_eq!(hub.set_lobby(2, Some(8), None, None, None).unwrap_err().0, "not_host");
        assert_eq!(hub.set_team(2, 0, Some(1)).unwrap_err().0, "not_host");
        assert_eq!(hub.set_team(2, 0, None).unwrap_err().0, "team_full", "1 на 0 — нельзя");
        hub.set_lobby(1, Some(1), None, None, None).unwrap();
        assert_eq!(hub.rooms[&code].seats, 2, "мест не меньше, чем игроков");
        hub.kick(1, 2).unwrap();
        assert_eq!(hub.rooms[&code].players.len(), 1);
    }

    #[test]
    fn relay_rules() {
        let mut hub = Hub::new();
        let (tx1, mut rx1) = conn();
        let (tx2, mut rx2) = conn();
        let (tx3, mut rx3) = conn();
        let code = hub.create(1, tx1, "Хост", None, None);
        hub.join(2, tx2, &code, "Б", None).unwrap();
        hub.join(3, tx3, &code, "В", None).unwrap();
        drain(&mut rx1);
        drain(&mut rx2);
        drain(&mut rx3);
        // Гость пишет только хосту
        hub.relay_text(2, Some(3), r#"{"move":[1,0]}"#);
        assert_eq!(drain(&mut rx1)[0]["from"], 2);
        assert!(drain(&mut rx3).is_empty());
        // Хост — одному игроку двоичным кадром
        hub.relay_binary(1, &[3, 9, 9]);
        match rx3.try_recv().unwrap() {
            Message::Binary(b) => assert_eq!(&b[..], &[1, 9, 9]),
            other => panic!("ждали двоичный кадр, пришло {other:?}"),
        }
        assert!(rx2.try_recv().is_err());
        // Хост — всем
        hub.relay_binary(1, &[0, 7]);
        assert!(matches!(rx2.try_recv(), Ok(Message::Binary(_))));
        assert!(matches!(rx3.try_recv(), Ok(Message::Binary(_))));
    }
}
