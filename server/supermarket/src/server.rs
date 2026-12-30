//! Соединения и комнаты: кто где, разбор сообщений, снимки. Сети здесь нет — она в net.rs.
//!
//! Игрока определяет соединение, а не поле сообщения: клиент не может действовать за другого.
//! Ошибка в одной комнате не трогает остальные: её состояние уходит в диагностику, комната закрывается,
//! а Host восстановит магазин из последнего целого снимка.

use std::collections::{BTreeMap, HashMap};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::atomic::AtomicUsize;
use std::sync::Arc;
use std::time::Instant;

use tokio::sync::{mpsc, Notify};
use tracing::{error, info, warn};

use crate::json::J;
use crate::obj;
use crate::room::{wall_ms, Host, Joined, Out, Outbox, Request, Restore, Room, Settings, MAX_PLAYERS, OVERLOAD_PAUSE_SECONDS};
use crate::sim::math::Rng;
use crate::sim::save::SaveError;
use crate::sim::world::Id;
use crate::sim::Game;
use crate::store::{make_record, Snapshot, Store};
use crate::wire::{clean_intent, clean_nickname, is_code, is_token, js_trim, new_code, new_token, sha256_hex, truncate_utf16, PROTOCOL_VERSION};

/// Предел для небольшого VPS: лишним — отказ, играющим хуже не становится.
const MAX_CONNECTIONS: usize = 2000;
const MAX_ROOMS: usize = 300;

/// Столько неверных сообщений — и соединение закрывается.
const MAX_BAD_MESSAGES: u32 = 20;
/// Клиент шлёт ping раз в секунду; тишина дольше — обрыв.
const SILENCE_SECONDS: f64 = 10.0;
const SNAPSHOT_SECONDS: f64 = 30.0;
const CLEANUP_SECONDS: f64 = 3600.0;
const ROOM_LIST_LIMIT: usize = 50;
const ROOM_LIST_INTERVAL_SECONDS: f64 = 1.0;
const MAX_ROOM_QUERY: usize = 40;

/// Коды закрытия WebSocket.
const POLICY_VIOLATION: u16 = 1008;
const SERVICE_RESTART: u16 = 1012;

/// Неверное сообщение: код и текст. Накопилось много — соединение закрывается.
struct Bad(&'static str, &'static str);

const NOT_HOST: Bad = Bad("NOT_HOST", "Только Host");
const IN_ROOM: Bad = Bad("IN_ROOM", "Уже в комнате");

/// Ответ отправителю, если он нужен.
type Reply = Result<Option<J>, Bad>;

fn problem(code: &'static str, message: impl Into<J>) -> J {
    obj! { "type" => "error", "code" => code, "message" => message.into() }
}

fn rejected(kind: &'static str, reason: impl Into<J>) -> Reply {
    Ok(Some(obj! { "type" => kind, "reason" => reason.into() }))
}

/// Выполняет действие комнаты; паника превращается в текст ошибки.
fn guard<T>(action: impl FnOnce() -> T) -> Result<T, String> {
    catch_unwind(AssertUnwindSafe(action)).map_err(|panic| {
        let text = panic.downcast_ref::<String>().cloned();
        text.or_else(|| panic.downcast_ref::<&str>().map(|s| s.to_string())).unwrap_or_else(|| "паника".into())
    })
}

/// Полная проверка магазина: загружается ли он.
fn check_shop(data: &J) -> Result<(), String> {
    guard(|| Game::restore(data, Rng::seeded(0), "p1".into()))?.map(drop).map_err(|SaveError(reason)| reason)
}

enum Place {
    Nowhere,
    /// Ждёт решения Host.
    Waiting { room: String, request: String },
    In { room: String, player: Id },
}

struct Conn {
    outbox: Outbox,
    address: String,
    nickname: String,
    /// Хеш ключа игрока; None — ещё не представился.
    token_hash: Option<String>,
    place: Place,
    bad: u32,
    heard_at: f64,
    listed_at: Option<f64>,
}

pub struct Server {
    started: Instant,
    /// None — без снимков.
    store: Option<Store>,
    rooms: BTreeMap<String, Room>,
    conns: HashMap<u64, Conn>,
    next_conn: u64,
    cleanup_at: f64,
    is_stopping: bool,
}

impl Server {
    /// Комнаты, открытые при остановке или падении сервера, поднимаются из снимков и ждут своих Host.
    pub fn new(store: Option<Store>) -> Server {
        let mut server =
            Server { started: Instant::now(), store, rooms: BTreeMap::new(), conns: HashMap::new(), next_conn: 1, cleanup_at: CLEANUP_SECONDS, is_stopping: false };
        server.raise_rooms();
        server
    }

    fn now(&self) -> f64 {
        self.started.elapsed().as_secs_f64()
    }

    pub fn room_count(&self) -> usize {
        self.rooms.len()
    }

    pub fn has_connections(&self) -> bool {
        !self.conns.is_empty()
    }

    fn free_code(&self) -> String {
        loop {
            let code = new_code();
            if !self.rooms.contains_key(&code) {
                return code;
            }
        }
    }

    /// Прежний код комнаты, если он верен и свободен.
    fn code_for(&self, meta: Option<&J>) -> String {
        let old = meta.and_then(|m| m.get("code")).and_then(J::str).filter(|c| is_code(c) && !self.rooms.contains_key(*c));
        old.map_or_else(|| self.free_code(), str::to_owned)
    }

    // ---------- соединения ----------

    /// None — сервер полон или останавливается.
    pub fn connect(&mut self, queue: mpsc::Sender<Out>, waiting: Arc<AtomicUsize>, kill: Arc<Notify>, address: String) -> Option<u64> {
        if self.is_stopping || self.conns.len() >= MAX_CONNECTIONS {
            return None;
        }
        let id = self.next_conn;
        self.next_conn += 1;
        let conn = Conn {
            outbox: Outbox { conn: id, queue, waiting, kill },
            address,
            nickname: String::new(),
            token_hash: None,
            place: Place::Nowhere,
            bad: 0,
            heard_at: self.now(),
            listed_at: None,
        };
        self.conns.insert(id, conn);
        Some(id)
    }

    /// Обрыв — не выход: место в комнате ждёт игрока. Ждавший решения Host просто уходит.
    pub fn disconnect(&mut self, id: u64) {
        let now = self.now();
        let Some(conn) = self.conns.remove(&id) else { return };
        match conn.place {
            Place::Nowhere => {}
            Place::Waiting { room, request } => {
                if let Some(room) = self.rooms.get_mut(&room) {
                    room.cancel_request(&request);
                }
            }
            Place::In { room, player } => {
                if let Some(room) = self.rooms.get_mut(&room).filter(|r| r.is_linked(&player, id)) {
                    room.disconnect(&player, id, now);
                    info!("Комната {}: связь с {} потеряна", room.code, conn.nickname);
                }
            }
        }
    }

    fn close(&mut self, id: u64, code: u16, reason: &'static str) {
        if let Some(conn) = self.conns.get(&id) {
            conn.outbox.close(code, reason);
        }
        self.disconnect(id);
    }

    /// Сообщение клиента; Err — код ошибки разбора.
    pub fn receive(&mut self, id: u64, message: Result<J, &'static str>) {
        let now = self.now();
        let Some(conn) = self.conns.get_mut(&id).filter(|_| !self.is_stopping) else { return };
        conn.heard_at = now;
        // Комната закрылась, игрока исключили или Host отказал — соединение свободно.
        let is_there = match &conn.place {
            Place::Nowhere => true,
            Place::Waiting { room, request } => self.rooms.get(room).is_some_and(|r| r.has_request(request, id)),
            Place::In { room, player } => self.rooms.get(room).is_some_and(|r| r.is_linked(player, id)),
        };
        if !is_there {
            conn.place = Place::Nowhere;
        }
        let handled = guard(|| message.map_err(|code| Bad(code, "Неверное сообщение")).and_then(|m| self.handle(id, &m, now)));
        let reply = handled.unwrap_or_else(|error| {
            error!("Сбой при разборе сообщения: {error}");
            if let Some(room) = self.own_room(id).map(|(room, _)| room.code.clone()) {
                self.crash(&room, "ошибка команды", &error);
            }
            Ok(None)
        });
        let Some(conn) = self.conns.get_mut(&id) else { return };
        match reply {
            Ok(None) => {}
            Ok(Some(message)) => conn.outbox.send(&message),
            Err(Bad(code, message)) => {
                conn.outbox.send(&problem(code, message));
                conn.bad += 1;
            }
        }
        if conn.bad >= MAX_BAD_MESSAGES {
            info!("Отключён за неверные сообщения: {}", conn.nickname);
            self.close(id, POLICY_VIOLATION, "Too many bad messages");
        }
    }

    /// Комната соединения и его игрок в ней.
    fn own_room(&mut self, id: u64) -> Option<(&mut Room, Id)> {
        let Place::In { room, player } = &self.conns.get(&id)?.place else { return None };
        Some((self.rooms.get_mut(room)?, player.clone()))
    }

    /// Комната, если это соединение её Host.
    fn hosted_room(&mut self, id: u64) -> Result<&mut Room, Bad> {
        self.own_room(id).filter(|(room, player)| player == room.host_id()).map(|(room, _)| room).ok_or(NOT_HOST)
    }

    fn handle(&mut self, id: u64, m: &J, now: f64) -> Reply {
        let text = |key: &str| m.get(key).and_then(J::str);
        let kind = text("type").unwrap_or_default();
        match kind {
            "ping" => {
                // Свой ping клиент меряет сам — его видит Host.
                if let (Some(rtt), Some((room, player))) = (m.get("rtt").and_then(J::num), self.own_room(id)) {
                    room.set_ping(&player, rtt.round().clamp(0.0, 60_000.0));
                }
                return Ok(m.get("id").and_then(J::int).map(|ping| obj! { "type" => "pong", "id" => ping }));
            }
            "rooms.list" => return Ok(Some(self.list_rooms(id, m, now))),
            "hello" => return self.hello(id, m),
            _ => {}
        }
        if self.conns.get(&id).is_none_or(|c| c.token_hash.is_none()) {
            return Err(Bad("NO_HELLO", "Сначала hello"));
        }
        match kind {
            "room.open" => self.open_room(id, m, now),
            "room.join" => self.join_room(id, m, now),
            "room.resume" => self.resume_room(id, m, now),
            "room.leave" => {
                self.leave_room(id);
                Ok(None)
            }
            "state.full" => {
                if let Some((room, player)) = self.own_room(id) {
                    room.request_full(&player);
                }
                Ok(None)
            }
            "join.answer" => {
                let room = self.hosted_room(id)?;
                let (Some(request), Some(accept)) = (text("requestId"), m.get("accept").and_then(J::bool)) else {
                    return Err(Bad("BAD_MESSAGE", "Неверный ответ"));
                };
                match room.answer_join(request, accept) {
                    Err(reason) => Ok(Some(problem("JOIN", reason))),
                    Ok(accepted) => {
                        let room = room.code.clone();
                        if let Some((guest, player)) = accepted.and_then(|a| Some((self.conns.get_mut(&a.conn)?, a.player))) {
                            guest.place = Place::In { room, player };
                        }
                        Ok(None)
                    }
                }
            }
            "room.settings" => {
                let room = self.hosted_room(id)?;
                match Settings::clean(m.get("settings")) {
                    Err(reason) => rejected("settings.rejected", reason),
                    Ok(settings) => {
                        room.update_settings(settings);
                        Ok(None)
                    }
                }
            }
            "room.kick" => {
                let room = self.hosted_room(id)?;
                let player = text("playerId").ok_or(Bad("BAD_MESSAGE", "Неверное исключение"))?;
                match room.kick(player, m.get("reason")) {
                    Err(reason) => rejected("kick.rejected", reason),
                    Ok(()) => {
                        info!("Комната {}: игрок {player} исключён", room.code);
                        Ok(None)
                    }
                }
            }
            "chat.send" => match self.own_room(id).ok_or_else(|| "Вы не в комнате".into()).and_then(|(room, player)| room.send_chat(&player, text("text"), now)) {
                Err(reason) => rejected("chat.rejected", reason),
                Ok(()) => Ok(None),
            },
            "input" => {
                // Ввод после выхода — не ошибка, просто опоздал.
                let Some((room, player)) = self.own_room(id) else { return Ok(None) };
                match (m.get("seq").and_then(J::int), clean_intent(m.get("intent"))) {
                    (Some(seq), Some(intent)) => {
                        room.push_input(&player, seq, intent);
                        Ok(None)
                    }
                    _ => Err(Bad("BAD_INPUT", "Неверный ввод")),
                }
            }
            "command" => {
                let (room, player) = self.own_room(id).ok_or(Bad("NO_ROOM", "Не в комнате"))?;
                let result = room.command(&player, m);
                if result.get("code").and_then(J::str) == Some("BAD_COMMAND") {
                    if let Some(conn) = self.conns.get_mut(&id) {
                        conn.bad += 1;
                    }
                }
                Ok(Some(obj! { "type" => "command.result", "commandId" => m.get("commandId").cloned(), "result" => result }))
            }
            _ => Err(Bad("UNKNOWN", "Неизвестный тип сообщения")),
        }
    }

    fn hello(&mut self, id: u64, m: &J) -> Reply {
        let Some(conn) = self.conns.get_mut(&id) else { return Ok(None) };
        if m.get("v").and_then(J::int) != Some(PROTOCOL_VERSION) {
            conn.outbox.send(&problem("VERSION", "Версия игры не совпадает с сервером. Обновите страницу"));
            self.close(id, POLICY_VIOLATION, "Protocol version");
            return Ok(None);
        }
        let nickname = clean_nickname(m.get("nickname")).ok_or(Bad("BAD_NICKNAME", "Неверный никнейм"))?;
        // Прежний ключ клиент предъявляет снова: по нему узнаются Host и игроки, в том числе после перезапуска.
        let token = m.get("token").and_then(J::str).filter(|t| is_token(t)).map_or_else(new_token, str::to_owned);
        conn.token_hash = Some(sha256_hex(&token));
        conn.nickname = nickname.to_owned();
        Ok(Some(obj! { "type" => "welcome", "token" => token, "nickname" => nickname.to_owned() }))
    }

    /// Публичные комнаты: поиск по названию и Host, «есть места», сортировка по игрокам или дню.
    fn list_rooms(&mut self, id: u64, m: &J, now: f64) -> J {
        let Some(conn) = self.conns.get_mut(&id) else { return J::Null };
        if conn.listed_at.is_some_and(|at| now - at < ROOM_LIST_INTERVAL_SECONDS) {
            return obj! { "type" => "rooms.list", "rooms" => J::Null, "reason" => "Слишком часто" };
        }
        conn.listed_at = Some(now);
        let query = js_trim(m.get("query").and_then(J::str).unwrap_or_default()).to_lowercase();
        let query = truncate_utf16(&query, MAX_ROOM_QUERY);
        let has_query = |text: &str| text.to_lowercase().contains(query);
        let free_only = m.get("freeOnly").and_then(J::bool) == Some(true);
        let by_day = m.get("sort").and_then(J::str) == Some("day");
        let mut list: Vec<_> = self.rooms.values().filter_map(Room::listing).collect();
        list.retain(|r| (!free_only || r.players < MAX_PLAYERS) && (has_query(&r.name) || has_query(&r.host)));
        list.sort_by_cached_key(|r| (std::cmp::Reverse(if by_day { r.day } else { r.players as i64 }), r.name.to_lowercase()));
        obj! { "type" => "rooms.list", "rooms" => list.iter().take(ROOM_LIST_LIMIT).map(|r| r.to_json()).collect::<Vec<J>>() }
    }

    // ---------- вход и выход ----------

    /// Свободное соединение: его данные для комнаты.
    fn newcomer(&self, id: u64) -> Result<Request, Bad> {
        let conn = self.conns.get(&id).filter(|c| matches!(c.place, Place::Nowhere)).ok_or(IN_ROOM)?;
        Ok(Request { nickname: conn.nickname.clone(), token_hash: conn.token_hash.clone().unwrap_or_default(), outbox: conn.outbox.clone() })
    }

    /// Host открывает комнату. Из серверного снимка его магазина и сохранения в браузере берётся более новое;
    /// повреждённое не используется. Возраст своего сохранения считает клиент — часы устройства не важны.
    /// Код, настройки, чат и места прежних игроков — из room.json, настройки формы — поверх.
    fn open_room(&mut self, id: u64, m: &J, now: f64) -> Reply {
        let host = self.newcomer(id)?;
        let settings = match Settings::clean(m.get("settings")) {
            Ok(settings) => settings,
            Err(reason) => return Ok(Some(problem("BAD_SETTINGS", reason))),
        };
        let hash = &host.token_hash;
        let mut meta = None;
        let mut on_server = None;
        // Своя комната ещё ждёт Host: она закрывается, её магазин — один из вариантов.
        let own = self.rooms.iter().find(|(_, room)| room.host_token_hash() == hash).map(|(code, room)| (code.clone(), room.is_host_online()));
        match own {
            Some((_, true)) => return Ok(Some(problem("HOST_BUSY", "У вас уже открыта комната (другая вкладка)"))),
            Some((code, false)) => {
                if let Some(mut room) = self.rooms.remove(&code) {
                    meta = Some(room.meta());
                    if !room.waits_for_host() {
                        let data = room.game.serialize();
                        match check_shop(&data) {
                            Ok(()) => on_server = Some(Snapshot { data, saved_at: wall_ms() }),
                            Err(error) => warn!("Комната {code}: магазин не прошёл проверку: {error}"),
                        }
                    }
                    room.close("Host открыл комнату заново");
                    self.finish(room);
                }
            }
            None if self.rooms.len() >= MAX_ROOMS => return Ok(Some(problem("SERVER_FULL", "На сервере нет места для новой комнаты. Попробуйте позже"))),
            None => {}
        }
        if let Some(store) = &self.store {
            meta = meta.or_else(|| store.read_meta(hash));
            on_server = on_server.or_else(|| store.read_snapshot(hash, check_shop));
        }
        let local_at = m.get("saveAgeMs").and_then(J::num).filter(|age| *age >= 0.0).map(|age| wall_ms() - age);
        let is_server_newer = on_server.as_ref().is_some_and(|s| local_at.is_none_or(|at| s.saved_at > at));
        let is_restored = on_server.is_some() || meta.is_some();
        let nothing = J::Null;
        let mut candidates = vec![("local", m.get("save").unwrap_or(&nothing))];
        if let Some(snapshot) = &on_server {
            candidates.insert(usize::from(!is_server_newer), ("server", &snapshot.data));
        }
        let code = self.code_for(meta.as_ref());
        let mut restore = meta.as_ref().and_then(Restore::from_meta);
        if let Some(restore) = &mut restore {
            restore.forget(hash);
        }
        for (source, save) in candidates {
            let seat = Host { nickname: host.nickname.clone(), token_hash: hash.clone(), outbox: Some(host.outbox.clone()) };
            let opened = guard(|| Room::new(code.clone(), save, seat, settings.clone(), restore.clone(), now));
            let mut room = match opened.unwrap_or_else(|error| Err(SaveError(error))) {
                Ok(room) => room,
                Err(SaveError(error)) => {
                    warn!("Магазин не принят ({source}): {error}");
                    continue;
                }
            };
            let day = room.game.day.day;
            let place = if source == "server" { "серверный снимок" } else { "локальное сохранение" };
            info!("Комната {code} открыта ({}): {place}, день {day}", host.nickname);
            if is_restored {
                room.system(format!("Магазин восстановлен: {place}, день {day}"), None);
            }
            let mut reply = room.opened();
            reply.push("restored", is_restored.then(|| obj! { "source" => source, "day" => day }));
            if let Some(conn) = self.conns.get_mut(&id) {
                conn.place = Place::In { room: code.clone(), player: room.host_id().clone() };
            }
            // Первый снимок — на ближайшем шаге.
            room.snapshot_at = now;
            self.rooms.insert(code, room);
            return Ok(Some(reply));
        }
        Err(Bad("BAD_SAVE", "Сервер не принял магазин: сохранение повреждено"))
    }

    fn room_by_code(&mut self, m: &J) -> Option<&mut Room> {
        let code = js_trim(m.get("code")?.str()?).to_uppercase();
        self.rooms.get_mut(&code).filter(|r| !r.is_closed)
    }

    fn join_room(&mut self, id: u64, m: &J, now: f64) -> Reply {
        let guest = self.newcomer(id)?;
        let address = self.conns.get(&id).map(|c| c.address.clone()).unwrap_or_default();
        let Some(room) = self.room_by_code(m) else { return rejected("join.rejected", "Комната не найдена") };
        let code = room.code.clone();
        let (place, reply) = match room.request_join(guest, m.get("password").and_then(J::str), &address, now) {
            Err(denied) => return Ok(Some(obj! { "type" => "join.rejected", "code" => denied.code, "reason" => denied.reason })),
            Ok(Joined::Entered(player)) => (Place::In { room: code, player }, None),
            Ok(Joined::Waiting(request)) => (Place::Waiting { room: code.clone(), request }, Some(obj! { "type" => "join.pending", "code" => code })),
        };
        if let Some(conn) = self.conns.get_mut(&id) {
            conn.place = place;
        }
        Ok(reply)
    }

    /// Возвращение после обрыва или перезагрузки страницы: согласие Host не нужно.
    fn resume_room(&mut self, id: u64, m: &J, now: f64) -> Reply {
        let guest = self.newcomer(id)?;
        let player = m.get("playerId").and_then(J::str);
        let (Some(player), Some(room)) = (player, self.room_by_code(m)) else { return rejected("resume.rejected", "Комната закрыта") };
        match room.resume(player, &guest.token_hash, guest.outbox, now) {
            Err(reason) => rejected("resume.rejected", reason),
            Ok(player) => {
                info!("Комната {}: {} вернулся", room.code, guest.nickname);
                let room = room.code.clone();
                if let Some(conn) = self.conns.get_mut(&id) {
                    conn.place = Place::In { room, player };
                }
                Ok(None)
            }
        }
    }

    fn leave_room(&mut self, id: u64) {
        let Some(conn) = self.conns.get_mut(&id) else { return };
        match std::mem::replace(&mut conn.place, Place::Nowhere) {
            Place::Nowhere => {}
            Place::Waiting { room, request } => {
                if let Some(room) = self.rooms.get_mut(&room) {
                    room.cancel_request(&request);
                }
            }
            Place::In { room, player } => {
                if let Some(room) = self.rooms.get_mut(&room) {
                    room.leave(&player);
                }
                self.finish_closed();
            }
        }
    }

    // ---------- снимки ----------

    /// Снимок магазина и комнаты. is_open — поднять её после перезапуска. Магазин проверяется, как при загрузке:
    /// негодный в снимки не попадает. Пока комната ждёт Host после перезапуска, магазин не меняется.
    fn save(&self, room: &Room, is_open: bool) -> Result<(), String> {
        let Some(store) = &self.store else { return Ok(()) };
        let mut record = None;
        if !room.is_broken && !room.waits_for_host() {
            let data = guard(|| room.game.serialize())?;
            check_shop(&data)?;
            record = Some(make_record(&data, wall_ms()));
        }
        let mut meta = room.meta();
        meta.push("open", is_open);
        meta.push("closedAt", (!is_open).then(wall_ms));
        store.save(room.host_token_hash(), record, &meta);
        Ok(())
    }

    /// Ошибка в комнате: состояние — в диагностику, комната закрывается.
    fn crash(&mut self, code: &str, what: &'static str, error: &str) {
        if let Some(mut room) = self.rooms.remove(code) {
            self.report(&room, what, error);
            room.close_broken();
            self.finish(room);
        }
    }

    fn report(&self, room: &Room, what: &'static str, error: &str) {
        error!("Комната {}: {what}: {error}", room.code);
        if let Some(store) = &self.store {
            let state = guard(|| room.game.net_state()).unwrap_or_else(|error| obj! { "unavailable" => error });
            let at = wall_ms();
            store.write_diagnostic(&room.code, at, &obj! { "code" => room.code.clone(), "at" => at, "what" => what, "error" => error.to_owned(), "state" => state });
        }
    }

    /// Последний снимок закрытой комнаты; сломанной — только её данные.
    fn finish(&self, mut room: Room) {
        if let Err(error) = self.save(&room, false) {
            self.report(&room, "снимок не прошёл проверку", &error);
            room.is_broken = true;
            let _ = self.save(&room, false);
        }
        info!("Комната {} закрыта", room.code);
    }

    fn finish_closed(&mut self) {
        let closed: Vec<String> = self.rooms.values().filter(|r| r.is_closed).map(|r| r.code.clone()).collect();
        for code in closed {
            if let Some(room) = self.rooms.remove(&code) {
                self.finish(room);
            }
        }
    }

    fn raise_rooms(&mut self) {
        let Some(store) = &self.store else { return };
        store.cleanup();
        let shops: Vec<_> = store.open_shops().into_iter().map(|(hash, meta)| (store.read_snapshot(&hash, check_shop), hash, meta)).collect();
        for (snapshot, hash, mut meta) in shops {
            let raised = snapshot.ok_or("нет целого снимка").and_then(|snapshot| {
                let restore = Restore::from_meta(&meta).ok_or("room.json повреждён")?;
                let nickname = clean_nickname(meta.get("hostNickname")).unwrap_or("Host").to_owned();
                let host = Host { nickname, token_hash: hash.clone(), outbox: None };
                Room::new(self.code_for(Some(&meta)), &snapshot.data, host, Settings::default(), Some(restore), self.now()).map_err(|_| "снимок не загрузился")
            });
            match raised {
                Ok(room) => {
                    info!("Комната {} восстановлена после перезапуска (день {}), ждём Host", room.code, room.game.day.day);
                    self.rooms.insert(room.code.clone(), room);
                }
                Err(error) => {
                    warn!("Комната магазина {} не восстановлена: {error}", &hash[..8]);
                    meta.push("open", false);
                    meta.push("closedAt", wall_ms());
                    if let Some(store) = &self.store {
                        store.save(&hash, None, &meta);
                    }
                }
            }
        }
    }

    // ---------- время ----------

    /// Шаг всех комнат, 20 раз в секунду; false — сервер остановлен.
    pub fn tick(&mut self) -> bool {
        if self.is_stopping {
            return false;
        }
        let now = self.now();
        let mut crashed = Vec::new();
        for room in self.rooms.values_mut() {
            let started = Instant::now();
            if let Err(error) = guard(|| room.step(now)) {
                crashed.push((room.code.clone(), error));
            } else if room.note_step_time(started.elapsed().as_secs_f64() * 1000.0, now) {
                warn!("ПЕРЕГРУЗКА: комната {} на паузе {OVERLOAD_PAUSE_SECONDS} с", room.code);
            }
        }
        for (code, error) in crashed {
            self.crash(&code, "ошибка симуляции", &error);
        }
        self.finish_closed();
        self.save_next(now);
        for conn in self.conns.values().filter(|c| now - c.heard_at > SILENCE_SECONDS) {
            conn.outbox.kill.notify_one();
        }
        if now >= self.cleanup_at {
            self.cleanup_at = now + CLEANUP_SECONDS;
            if let Some(store) = &self.store {
                store.cleanup();
            }
        }
        true
    }

    /// Снимок каждой комнаты раз в 30 секунд; за шаг — не больше одного, чтобы не задерживать остальных.
    fn save_next(&mut self, now: f64) {
        let Some(room) = self.rooms.values_mut().filter(|r| r.snapshot_at <= now).min_by(|a, b| a.snapshot_at.total_cmp(&b.snapshot_at)) else { return };
        room.snapshot_at = now + SNAPSHOT_SECONDS;
        let code = room.code.clone();
        if let Some(Err(error)) = self.rooms.get(&code).map(|room| self.save(room, true)) {
            self.crash(&code, "снимок не прошёл проверку", &error);
        }
    }

    /// Остановка сервера: снимки всех комнат на диске, игроки предупреждены и вернутся сами.
    pub fn stop(&mut self) {
        self.is_stopping = true;
        let rooms = std::mem::take(&mut self.rooms);
        let count = rooms.len();
        for room in rooms.into_values() {
            room.broadcast(&obj! { "type" => "server.restart" }, None);
            if let Err(error) = self.save(&room, true) {
                self.report(&room, "снимок не прошёл проверку", &error);
            }
        }
        if let Some(store) = &self.store {
            store.flush();
        }
        for conn in self.conns.values() {
            conn.outbox.close(SERVICE_RESTART, "Server restart");
        }
        info!("Сервер остановлен, комнат сохранено: {count}");
    }
}
