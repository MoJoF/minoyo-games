//! Комната: общий магазин Host, до 8 игроков, симуляция 20 Гц.
//!
//! Соединений здесь нет: игроку пишем через `Outbox`, время (`now`, секунды) приходит снаружи.
//! Обрыв связи не удаляет игрока — место ждёт его 30 секунд; не вернулся Host — комната закрывается.
//! Восстановленная из снимка комната держит места прежних игроков 5 минут, а после перезапуска сервера стоит
//! на паузе, пока не вернётся Host. Игроков узнаём по хешу токена.

use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use axum::extract::ws::Utf8Bytes;
use tokio::sync::{mpsc, Notify};

use crate::delta;
use crate::json::J;
use crate::obj;
use crate::sim::interaction::Press;
use crate::sim::math::Rng;
use crate::sim::save::SaveError;
use crate::sim::world::Id;
use crate::sim::{Game, Intent};
use crate::wire::{
    clean_text, is_sha256_hex, js_length, js_trim, same_secret, sha256_hex, truncate_utf16, MAX_CHAT_LENGTH, MAX_KICK_REASON, MAX_SHOP_NAME, PASSWORD_MAX,
    PASSWORD_MIN,
};

pub const TICK_SECONDS: f64 = 1.0 / 20.0;
/// Состояние уходит 10 раз в секунду изменениями; раз в 30 секунд — целиком.
const STATE_EVERY_TICKS: u64 = 2;
const FULL_STATE_EVERY: u64 = 300;
pub const MAX_PLAYERS: usize = 8;
/// Ввод, ждущий своего шага; лишний складывается в соседний.
const MAX_QUEUED_INPUTS: usize = 10;
/// За сколько шагов без ввода засчитывается опоздавший.
const MAX_OWED_STEPS: usize = 5;

pub const RECONNECT_WAIT_SECONDS: f64 = 30.0;
const RESTORE_WAIT_SECONDS: f64 = 300.0;

/// Шаг в среднем дольше 50 мс за 10 секунд — пауза на 10 секунд.
const OVERLOAD_STEP_MS: f64 = 50.0;
const OVERLOAD_WINDOW_TICKS: usize = 200;
pub const OVERLOAD_PAUSE_SECONDS: f64 = 10.0;

/// Пять неверных паролей с одного адреса — минута ожидания.
const PASSWORD_ATTEMPTS: u32 = 5;
const PASSWORD_LOCK_SECONDS: f64 = 60.0;
const CHAT_INTERVAL_SECONDS: f64 = 1.0;
const CHAT_HISTORY: usize = 100;
const DEFAULT_KICK_REASON: &str = "Без причины";

/// Настоящее время, мс с 1970.
pub fn wall_ms() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as f64
}

// ---------- отправка ----------

pub enum Out {
    Text(Utf8Bytes),
    Close(u16, &'static str),
}

impl Out {
    pub fn size(&self) -> usize {
        match self {
            Out::Text(text) => text.len(),
            Out::Close(..) => 0,
        }
    }
}

/// Сколько байт может ждать отправки одному игроку. Вдвое больше самого крупного сообщения, которое сервер принимает.
const MAX_WAITING_BYTES: usize = 4 * 1024 * 1024;

/// Очередь сообщений одного соединения.
#[derive(Clone)]
pub struct Outbox {
    pub conn: u64,
    pub queue: mpsc::Sender<Out>,
    /// Байт в очереди: прибавляет push, вычитает тот, кто отправляет (net.rs).
    pub waiting: Arc<AtomicUsize>,
    /// Оборвать соединение.
    pub kill: Arc<Notify>,
}

impl Outbox {
    /// Очередь полна — клиент не успевает читать: соединение обрывается, он вернётся сам.
    /// Одно сообщение проходит всегда, каким бы большим ни было.
    fn push(&self, out: Out) {
        let size = out.size();
        let waiting = self.waiting.fetch_add(size, Ordering::Relaxed);
        if (waiting > 0 && waiting + size > MAX_WAITING_BYTES) || self.queue.try_send(out).is_err() {
            self.waiting.fetch_sub(size, Ordering::Relaxed);
            self.kill.notify_one();
        }
    }

    pub fn text(&self, text: Utf8Bytes) {
        self.push(Out::Text(text));
    }

    pub fn send(&self, message: &J) {
        self.text(message.to_string().into());
    }

    pub fn close(&self, code: u16, reason: &'static str) {
        self.push(Out::Close(code, reason));
    }
}

// ---------- настройки и восстановление ----------

/// Проверенные настройки комнаты; None — не менять.
#[derive(Clone, Default)]
pub struct Settings {
    name: Option<Option<String>>,
    is_public: Option<bool>,
    password: Option<Option<String>>,
    accepting: Option<bool>,
}

impl Settings {
    /// Неверное значение — отказ с причиной, ничего не меняется.
    pub fn clean(raw: Option<&J>) -> Result<Settings, String> {
        let mut settings = Settings::default();
        let Some(raw) = raw.filter(|r| r.is_obj()) else { return Ok(settings) };
        if let Some(name) = raw.get("name") {
            let name = name.str().map(js_trim);
            settings.name = Some(match name {
                Some("") => None,
                _ => Some(
                    name.and_then(|n| clean_text(n, 1, MAX_SHOP_NAME))
                        .ok_or_else(|| format!("Название — до {MAX_SHOP_NAME} символов, обычный текст"))?
                        .to_owned(),
                ),
            });
        }
        if let Some(visibility) = raw.get("visibility") {
            settings.is_public = Some(match visibility.str() {
                Some("public") => true,
                Some("private") => false,
                _ => return Err("Неверная видимость".into()),
            });
        }
        if let Some(password) = raw.get("password") {
            let is_removed = password.is_null() || password.str() == Some("");
            settings.password = Some(match is_removed {
                true => None,
                false => Some(
                    password
                        .str()
                        .and_then(|p| clean_text(p, PASSWORD_MIN, PASSWORD_MAX))
                        .ok_or_else(|| format!("Пароль — от {PASSWORD_MIN} до {PASSWORD_MAX} символов"))?
                        .to_owned(),
                ),
            });
        }
        if let Some(accepting) = raw.get("accepting") {
            settings.accepting = Some(accepting.bool().ok_or("Неверная настройка")?);
        }
        Ok(settings)
    }
}

#[derive(Clone)]
struct Guest {
    id: Id,
    nickname: String,
    token_hash: String,
    order: i64,
}

/// Прежние данные комнаты из room.json.
#[derive(Clone)]
pub struct Restore {
    host_id: Id,
    next_session: i64,
    is_public: bool,
    password_hash: Option<String>,
    accepting: bool,
    guests: Vec<Guest>,
    chat: VecDeque<J>,
    next_chat: i64,
}

/// Номер сессии: `p` и число до шести цифр.
fn session_number(id: &str) -> Option<i64> {
    let digits = id.strip_prefix('p')?;
    let is_number = (1..=6).contains(&digits.len()) && digits.bytes().all(|b| b.is_ascii_digit()) && !digits.starts_with('0');
    is_number.then(|| digits.parse().ok())?
}

impl Restore {
    /// None — room.json негоден, комната откроется как новая.
    pub fn from_meta(meta: &J) -> Option<Restore> {
        let text = |value: &J, key: &str| value.get(key).and_then(J::str).map(str::to_owned);
        let int = |value: &J, key: &str| value.get(key).and_then(J::int);
        let host_id = text(meta, "hostId")?;
        let mut max_id = session_number(&host_id)?;
        let next_session = int(meta, "nextSession")?;
        let mut ids = HashSet::from([host_id.clone()]);
        let mut guests = Vec::new();
        for guest in meta.get("guests").and_then(J::arr).unwrap_or_default() {
            let (Some(id), Some(nickname), Some(token_hash)) = (text(guest, "playerId"), text(guest, "nickname"), text(guest, "tokenHash")) else { continue };
            let Some(number) = session_number(&id).filter(|_| is_sha256_hex(&token_hash)) else { continue };
            if guests.len() == MAX_PLAYERS - 1 || !ids.insert(id.clone()) {
                continue;
            }
            max_id = max_id.max(number);
            let nickname = truncate_utf16(&nickname, 40).to_owned();
            guests.push(Guest { id: id.into(), nickname, token_hash, order: int(guest, "order").unwrap_or(0) });
        }
        let is_message = |m: &&J| int(m, "id").is_some() && text(m, "text").is_some() && matches!(m.get("kind").and_then(J::str), Some("player" | "system"));
        let mut chat: VecDeque<J> = meta.get("chat").and_then(J::arr).unwrap_or_default().iter().filter(is_message).cloned().collect();
        chat.drain(..chat.len().saturating_sub(CHAT_HISTORY));
        let next_chat = chat.iter().filter_map(|m| Some(int(m, "id")? + 1)).chain(int(meta, "nextChat")).max().unwrap_or(1);
        Some(Restore {
            host_id: host_id.into(),
            next_session: next_session.max(max_id + 1),
            is_public: text(meta, "visibility").as_deref() == Some("public"),
            password_hash: text(meta, "passwordHash").filter(|h| is_sha256_hex(h)),
            accepting: meta.get("accepting").and_then(J::bool) != Some(false),
            guests,
            chat,
            next_chat,
        })
    }

    /// Место этого игрока не держать: он сам открывает комнату.
    pub fn forget(&mut self, token_hash: &str) {
        self.guests.retain(|g| g.token_hash != token_hash);
    }
}

// ---------- участники ----------

struct Input {
    seq: i64,
    intent: Intent,
}

/// Ввод за два шага одним: движение — последнее, нажатия — оба.
fn merge(older: Input, newer: Input) -> Input {
    let (a, b) = (older.intent, newer.intent);
    let switch_dir = if b.press.switch_dir != 0.0 { b.press.switch_dir } else { a.press.switch_dir };
    let intent = Intent {
        press: Press { pressed: a.press.pressed || b.press.pressed, point_click: a.press.point_click || b.press.point_click, switch_dir, ..b.press },
        take_pressed: a.take_pressed || b.take_pressed,
        drop_pressed: a.drop_pressed || b.drop_pressed,
        undo_pressed: a.undo_pressed || b.undo_pressed,
        redo_pressed: a.redo_pressed || b.redo_pressed,
        ..b
    };
    Input { seq: newer.seq, intent }
}

/// Ввод не пришёл: движение и удержание продолжаются, нажатия — нет.
fn continued(last: &Intent) -> Intent {
    Intent {
        direction: last.direction,
        press: Press { held: last.press.held, point_id: last.press.point_id.clone(), ..Press::default() },
        take_held: last.take_held,
        ..Intent::default()
    }
}

enum Link {
    Online(Outbox),
    /// Связь потеряна; место держится до `until`.
    Away { until: f64 },
    /// Место прежнего игрока восстановленной комнаты: персонажа ещё нет.
    Reserved { until: f64 },
}

struct Member {
    id: Id,
    nickname: String,
    token_hash: String,
    order: i64,
    link: Link,
    inputs: VecDeque<Input>,
    last: Intent,
    /// Шаги, сделанные продолжением без ввода: опоздавший ввод засчитывается за них.
    owed: usize,
    /// Следующее состояние ему — полное.
    need_full: bool,
    last_chat_at: Option<f64>,
}

impl Member {
    fn new(guest: Guest, link: Link) -> Member {
        let Guest { id, nickname, token_hash, order } = guest;
        Member { id, nickname, token_hash, order, link, inputs: VecDeque::new(), last: Intent::default(), owed: 0, need_full: true, last_chat_at: None }
    }

    fn outbox(&self) -> Option<&Outbox> {
        match &self.link {
            Link::Online(outbox) => Some(outbox),
            _ => None,
        }
    }

    fn is_online(&self) -> bool {
        self.outbox().is_some()
    }

    fn is_reserved(&self) -> bool {
        matches!(self.link, Link::Reserved { .. })
    }

    fn away_until(&self) -> Option<f64> {
        match self.link {
            Link::Online(_) => None,
            Link::Away { until } | Link::Reserved { until } => Some(until),
        }
    }

    fn relink(&mut self, link: Link) {
        self.link = link;
        self.inputs.clear();
        self.last = Intent::default();
        self.owed = 0;
        self.need_full = true;
    }

    /// Намерение на шаг и номер обработанного ввода. Шаг без ввода уже сделан продолжением прежнего движения,
    /// поэтому опоздавший ввод засчитывается за него: иначе сервер уходил бы вперёд предсказания клиента.
    fn next_intent(&mut self) -> (Option<i64>, Intent) {
        let Some(mut next) = self.inputs.pop_front() else {
            self.owed = (self.owed + 1).min(MAX_OWED_STEPS);
            return (None, continued(&self.last));
        };
        let mut is_late = false;
        if self.owed > 0 {
            self.owed -= 1;
            match self.inputs.pop_front() {
                Some(after) => next = merge(next, after),
                None => is_late = true,
            }
        }
        self.last = next.intent.clone();
        if is_late {
            // Движение уже сделано — остались нажатия.
            next.intent.direction = (0.0, 0.0);
        }
        (Some(next.seq), next.intent)
    }
}

// ---------- вход ----------

/// Просьба войти: ждёт решения Host.
pub struct Request {
    pub nickname: String,
    pub token_hash: String,
    pub outbox: Outbox,
}

/// Отказ: код для клиента и текст для игрока.
pub struct Denied {
    pub code: &'static str,
    pub reason: &'static str,
}

pub enum Joined {
    /// Прежний игрок восстановленной комнаты: вошёл сразу.
    Entered(Id),
    /// Host решает; номер запроса.
    Waiting(String),
}

/// Гость, которого впустил Host: его соединение и сессия.
pub struct Accepted {
    pub conn: u64,
    pub player: Id,
}

pub struct Host {
    pub nickname: String,
    pub token_hash: String,
    /// None — комната поднята после перезапуска сервера, Host ещё не вернулся.
    pub outbox: Option<Outbox>,
}

/// Почему ушёл игрок.
#[derive(Clone, Copy)]
enum Left {
    Himself,
    Timeout,
    Kicked,
}

enum Pause {
    /// После перезапуска: до возвращения Host.
    Host,
    Overload { until: f64 },
}

impl Pause {
    fn name(&self) -> &'static str {
        match self {
            Pause::Host => "host",
            Pause::Overload { .. } => "overload",
        }
    }
}

#[derive(Default)]
struct Attempts {
    fails: u32,
    locked_until: Option<f64>,
}

pub struct Room {
    pub code: String,
    pub game: Game,
    pub is_closed: bool,
    /// Закрыта из-за ошибки: состояние не идёт в снимки.
    pub is_broken: bool,
    /// Когда писать следующий снимок.
    pub snapshot_at: f64,
    paused: Option<Pause>,
    /// Первый — Host.
    members: Vec<Member>,
    next_session: i64,
    requests: Vec<(String, Request)>,
    next_request: u64,
    is_public: bool,
    password_hash: Option<String>,
    accepting: bool,
    /// Неверные пароли по адресам.
    attempts: HashMap<String, Attempts>,
    /// Исключённые: не войдут, пока комната открыта.
    banned: HashSet<String>,
    chat: VecDeque<J>,
    next_chat: i64,
    tick: u64,
    /// Номер последнего состояния и оно само — основа для изменений.
    state_seq: u64,
    last_state: Option<J>,
    step_times: VecDeque<f64>,
    step_total: f64,
}

impl Room {
    /// Комната из сохранения магазина; негодное сохранение — ошибка. Настройки ложатся поверх прежних.
    pub fn new(code: String, save: &J, host: Host, settings: Settings, restore: Option<Restore>, now: f64) -> Result<Room, SaveError> {
        let restore = restore.unwrap_or_else(|| Restore {
            host_id: "p1".into(),
            next_session: 2,
            is_public: false,
            password_hash: None,
            accepting: true,
            guests: Vec::new(),
            chat: VecDeque::new(),
            next_chat: 1,
        });
        let mut game = Game::restore(save, Rng::from_system(), restore.host_id.clone())?;
        game.sessions[0].nickname.clone_from(&host.nickname);
        let until = now + RESTORE_WAIT_SECONDS;
        let is_away = host.outbox.is_none();
        let link = host.outbox.map_or(Link::Away { until }, Link::Online);
        let seat = Guest { id: restore.host_id, nickname: host.nickname, token_hash: host.token_hash, order: 0 };
        let mut members = vec![Member::new(seat, link)];
        members.extend(restore.guests.into_iter().map(|g| Member::new(g, Link::Reserved { until })));
        let mut room = Room {
            code,
            game,
            is_closed: false,
            is_broken: false,
            snapshot_at: now,
            paused: None,
            members,
            next_session: restore.next_session,
            requests: Vec::new(),
            next_request: 1,
            is_public: restore.is_public,
            password_hash: restore.password_hash,
            accepting: restore.accepting,
            attempts: HashMap::new(),
            banned: HashSet::new(),
            chat: restore.chat,
            next_chat: restore.next_chat,
            tick: 0,
            state_seq: 0,
            last_state: None,
            step_times: VecDeque::new(),
            step_total: 0.0,
        };
        if is_away {
            let id = room.host().id.clone();
            room.game.set_offline(&id, true);
            room.pause(Pause::Host);
        }
        room.apply(settings);
        Ok(room)
    }

    // ---------- настройки и список ----------

    fn apply(&mut self, settings: Settings) {
        if let Some(name) = settings.name {
            self.game.shop_name = name;
        }
        if let Some(is_public) = settings.is_public {
            self.is_public = is_public;
        }
        if let Some(password) = settings.password {
            self.password_hash = password.map(|p| sha256_hex(&p));
        }
        if let Some(accepting) = settings.accepting {
            self.accepting = accepting;
        }
    }

    pub fn update_settings(&mut self, settings: Settings) {
        self.apply(settings);
        self.broadcast(&obj! { "type" => "room.settings", "settings" => self.settings() }, None);
    }

    fn name(&self) -> String {
        self.game.shop_name.clone().unwrap_or_else(|| format!("Магазин {}", self.host().nickname))
    }

    fn visibility(&self) -> &'static str {
        if self.is_public { "public" } else { "private" }
    }

    /// Пароль не уходит никому — только «есть пароль».
    fn settings(&self) -> J {
        obj! {
            "name" => self.name(),
            "customName" => self.game.shop_name.clone(),
            "visibility" => self.visibility(),
            "hasPassword" => self.password_hash.is_some(),
            "accepting" => self.accepting,
        }
    }

    /// Строка списка комнат; None — в списке её нет.
    pub fn listing(&self) -> Option<Listing> {
        (!self.is_closed && self.is_public && self.accepting).then(|| Listing {
            code: self.code.clone(),
            name: self.name(),
            host: self.host().nickname.clone(),
            players: self.members.len(),
            day: self.game.day.day,
            is_locked: self.password_hash.is_some(),
        })
    }

    // ---------- участники и рассылка ----------

    fn host(&self) -> &Member {
        &self.members[0]
    }

    pub fn host_id(&self) -> &Id {
        &self.host().id
    }

    pub fn host_token_hash(&self) -> &str {
        &self.host().token_hash
    }

    pub fn is_host_online(&self) -> bool {
        self.host().is_online()
    }

    fn member_mut(&mut self, id: &str) -> Option<&mut Member> {
        self.members.iter_mut().find(|m| &*m.id == id)
    }

    /// Игрок здесь и пишет через это соединение (исключённого и заменённое соединение комната отпускает).
    pub fn is_linked(&self, id: &str, conn: u64) -> bool {
        let is_his = |m: &Member| &*m.id == id && m.outbox().is_some_and(|o| o.conn == conn);
        !self.is_closed && self.members.iter().any(is_his)
    }

    pub fn has_request(&self, request: &str, conn: u64) -> bool {
        self.requests.iter().any(|(id, r)| id == request && r.outbox.conn == conn)
    }

    pub fn broadcast(&self, message: &J, except: Option<&str>) {
        let text = Utf8Bytes::from(message.to_string());
        let listeners = self.members.iter().filter(|m| Some(&*m.id) != except);
        listeners.filter_map(Member::outbox).for_each(|o| o.text(text.clone()));
    }

    fn send_to_host(&self, message: &J) {
        if let Some(outbox) = self.host().outbox() {
            outbox.send(message);
        }
    }

    /// Всё о комнате для вошедшего и вернувшегося.
    fn describe(&self, kind: &'static str, player: &Id) -> J {
        obj! {
            "type" => kind,
            "code" => self.code.clone(),
            "playerId" => player,
            "state" => self.game.net_state(),
            "settings" => self.settings(),
            "chat" => self.chat.iter().cloned().collect::<Vec<J>>(),
            "paused" => self.paused.as_ref().map(Pause::name),
        }
    }

    /// Ответ Host, открывшему комнату.
    pub fn opened(&self) -> J {
        self.describe("room.opened", self.host_id())
    }

    // ---------- вход ----------

    fn check_password(&mut self, password: Option<&str>, address: &str, now: f64) -> Result<(), Denied> {
        const LOCKED: Denied = Denied { code: "PASSWORD_LOCKED", reason: "Слишком много попыток, подождите минуту" };
        let Some(expected) = &self.password_hash else { return Ok(()) };
        let entry = self.attempts.entry(address.to_owned()).or_default();
        if entry.locked_until.is_some_and(|until| until > now) {
            return Err(LOCKED);
        }
        if password.is_some_and(|p| js_length(p) <= PASSWORD_MAX * 2 && same_secret(&sha256_hex(p), expected)) {
            self.attempts.remove(address);
            return Ok(());
        }
        // Ожидание прошло — счёт заново.
        if entry.locked_until.take().is_some() {
            entry.fails = 0;
        }
        entry.fails += 1;
        if entry.fails >= PASSWORD_ATTEMPTS {
            entry.locked_until = Some(now + PASSWORD_LOCK_SECONDS);
            return Err(LOCKED);
        }
        let is_empty = password.is_none_or(str::is_empty);
        Err(Denied { code: "PASSWORD", reason: if is_empty { "Нужен пароль" } else { "Неверный пароль" } })
    }

    /// Просьба войти: решает Host. Прежний игрок восстановленной комнаты входит сразу, без пароля.
    pub fn request_join(&mut self, guest: Request, password: Option<&str>, address: &str, now: f64) -> Result<Joined, Denied> {
        if self.banned.contains(&guest.token_hash) {
            return Err(Denied { code: "BANNED", reason: "Вас исключили из этой комнаты" });
        }
        if let Some(seat) = self.members.iter_mut().find(|m| m.is_reserved() && m.token_hash == guest.token_hash) {
            seat.nickname = guest.nickname;
            let id = seat.id.clone();
            self.come_online(&id, guest.outbox);
            self.introduce(&id, "вернулся в комнату");
            return Ok(Joined::Entered(id));
        }
        if !self.accepting {
            return Err(Denied { code: "NOT_ACCEPTING", reason: "Комната закрыта для новых игроков" });
        }
        if self.members.len() >= MAX_PLAYERS {
            return Err(Denied { code: "FULL", reason: "Комната заполнена" });
        }
        self.check_password(password, address, now)?;
        let id = format!("r{}", self.next_request);
        self.next_request += 1;
        // Host без связи увидит запрос, когда вернётся.
        self.send_to_host(&join_request(&id, &guest));
        self.requests.push((id.clone(), guest));
        Ok(Joined::Waiting(id))
    }

    /// Вошедшему — вся комната, остальным — кто пришёл.
    fn introduce(&mut self, id: &Id, text: &str) {
        let Some(member) = self.members.iter().find(|m| m.id == *id) else { return };
        let nickname = member.nickname.clone();
        if let Some(outbox) = member.outbox() {
            outbox.send(&self.describe("join.accepted", id));
        }
        self.broadcast(&obj! { "type" => "player.joined", "playerId" => id, "nickname" => nickname.clone() }, Some(id));
        self.system(format!("{nickname} {text}"), None);
    }

    /// Гость передумал или отключился, пока ждал.
    pub fn cancel_request(&mut self, id: &str) {
        let before = self.requests.len();
        self.requests.retain(|(r, _)| r != id);
        if self.requests.len() < before {
            self.send_to_host(&obj! { "type" => "join.cancelled", "requestId" => id.to_owned() });
        }
    }

    /// Решение Host. Ok(None) — отказал.
    pub fn answer_join(&mut self, id: &str, accept: bool) -> Result<Option<Accepted>, &'static str> {
        let index = self.requests.iter().position(|(r, _)| r == id).ok_or("Запрос уже не действует")?;
        let (_, guest) = self.requests.remove(index);
        if !accept {
            guest.outbox.send(&join_rejected("Host отклонил запрос"));
            return Ok(None);
        }
        if self.members.len() >= MAX_PLAYERS {
            guest.outbox.send(&join_rejected("Комната заполнена"));
            return Err("Комната заполнена");
        }
        let player: Id = format!("p{}", self.next_session).into();
        // Внешность — по порядку входа.
        let order = self.next_session - 1;
        self.next_session += 1;
        self.game.add_session(player.clone(), guest.nickname.clone(), order);
        let conn = guest.outbox.conn;
        let seat = Guest { id: player.clone(), nickname: guest.nickname, token_hash: guest.token_hash, order };
        self.members.push(Member::new(seat, Link::Online(guest.outbox)));
        self.introduce(&player, "вошёл в комнату");
        Ok(Some(Accepted { conn, player }))
    }

    // ---------- обрыв и возвращение ----------

    /// Связь потеряна: место ждёт игрока. Если он уже вернулся по другому соединению, ничего не меняется.
    pub fn disconnect(&mut self, id: &str, conn: u64, now: f64) {
        if !self.is_linked(id, conn) {
            return;
        }
        let is_host = id == &**self.host_id();
        let Some(member) = self.member_mut(id) else { return };
        member.relink(Link::Away { until: now + RECONNECT_WAIT_SECONDS });
        let nickname = member.nickname.clone();
        self.game.set_offline(id, true);
        for session in &mut self.game.sessions {
            if &*session.id == id {
                session.ping = None;
            } else if is_host {
                // Без Host компьютер у гостей закрывается.
                session.close_computer();
            }
        }
        self.broadcast(
            &obj! { "type" => "player.offline", "playerId" => id.to_owned(), "nickname" => nickname.clone(), "host" => is_host, "seconds" => RECONNECT_WAIT_SECONDS },
            None,
        );
        let text = match is_host {
            true => format!("Host {nickname}: связь потеряна, ожидание {RECONNECT_WAIT_SECONDS} с"),
            false => format!("{nickname}: связь потеряна"),
        };
        self.system(text, None);
    }

    /// Игрок вернулся: токен должен быть его. Прежнее соединение, если ещё живо, обрывается.
    pub fn resume(&mut self, id: &str, token_hash: &str, outbox: Outbox, now: f64) -> Result<Id, &'static str> {
        let member = self.members.iter().find(|m| &*m.id == id && m.token_hash == token_hash).ok_or("Вас нет в этой комнате")?;
        let (id, nickname) = (member.id.clone(), member.nickname.clone());
        let is_host = id == *self.host_id();
        let previous = member.outbox().cloned();
        self.come_online(&id, outbox.clone());
        match previous {
            Some(previous) => previous.kill.notify_one(),
            None => {
                self.broadcast(&obj! { "type" => "player.online", "playerId" => &id, "nickname" => nickname.clone(), "host" => is_host }, Some(&id));
                self.system(format!("{nickname} восстановил соединение"), Some(&id));
            }
        }
        if is_host && matches!(self.paused, Some(Pause::Host)) {
            self.unpause();
        }
        let mut message = self.describe("room.resumed", &id);
        message.push("role", if is_host { "host" } else { "guest" });
        message.push("hostAwaySeconds", self.host().away_until().map(|until| (until - now).max(0.0)));
        outbox.send(&message);
        if is_host {
            self.requests.iter().for_each(|(request, guest)| outbox.send(&join_request(request, guest)));
        }
        Ok(id)
    }

    /// Прежний игрок восстановленной комнаты появляется в зале, как новый.
    fn come_online(&mut self, id: &Id, outbox: Outbox) {
        let Some(member) = self.members.iter_mut().find(|m| m.id == *id) else { return };
        if member.is_reserved() {
            self.game.add_session(id.clone(), member.nickname.clone(), member.order);
        } else {
            self.game.set_offline(id, false);
        }
        member.relink(Link::Online(outbox));
    }

    // ---------- пауза и перегрузка ----------

    /// Время магазина останавливается; ввод принимается, но мир не двигает.
    fn pause(&mut self, pause: Pause) {
        if self.paused.is_some() {
            return;
        }
        let text = match pause {
            Pause::Host => "Сервер перезапущен: ждём Host",
            Pause::Overload { .. } => "Сервер перегружен, комната на паузе",
        };
        self.broadcast(&obj! { "type" => "room.paused", "reason" => pause.name() }, None);
        self.paused = Some(pause);
        self.system(text.into(), None);
    }

    fn unpause(&mut self) {
        let text = match self.paused.take() {
            Some(Pause::Host) => "Host вернулся, игра продолжается",
            Some(Pause::Overload { .. }) => "Комната продолжает работу",
            None => return,
        };
        self.step_times.clear();
        self.step_total = 0.0;
        self.broadcast(&obj! { "type" => "room.unpaused" }, None);
        self.system(text.into(), None);
    }

    /// Магазин ждёт Host после перезапуска и не меняется.
    pub fn waits_for_host(&self) -> bool {
        matches!(self.paused, Some(Pause::Host))
    }

    /// Сколько длился шаг. true — комната перегружена и встала на паузу.
    pub fn note_step_time(&mut self, ms: f64, now: f64) -> bool {
        if self.paused.is_some() {
            return false;
        }
        self.step_times.push_back(ms);
        self.step_total += ms;
        if self.step_times.len() > OVERLOAD_WINDOW_TICKS {
            self.step_total -= self.step_times.pop_front().unwrap_or(0.0);
        }
        let is_overloaded = self.step_times.len() == OVERLOAD_WINDOW_TICKS && self.step_total / OVERLOAD_WINDOW_TICKS as f64 > OVERLOAD_STEP_MS;
        if is_overloaded {
            self.pause(Pause::Overload { until: now + OVERLOAD_PAUSE_SECONDS });
        }
        is_overloaded
    }

    /// Данные комнаты для room.json. Токенов и пароля здесь нет — только хеши.
    pub fn meta(&self) -> J {
        let guest = |m: &Member| obj! { "playerId" => &m.id, "nickname" => m.nickname.clone(), "tokenHash" => m.token_hash.clone(), "order" => m.order };
        obj! {
            "code" => self.code.clone(),
            "hostNickname" => self.host().nickname.clone(),
            "hostId" => self.host_id(),
            "nextSession" => self.next_session,
            "visibility" => self.visibility(),
            "passwordHash" => self.password_hash.clone(),
            "accepting" => self.accepting,
            "guests" => self.members[1..].iter().map(guest).collect::<Vec<J>>(),
            "chat" => self.chat.iter().cloned().collect::<Vec<J>>(),
            "nextChat" => self.next_chat,
        }
    }

    /// Клиент пропустил изменение — следующее состояние ему полное.
    pub fn request_full(&mut self, id: &str) {
        if let Some(member) = self.member_mut(id) {
            member.need_full = true;
        }
    }

    pub fn set_ping(&mut self, id: &str, ms: f64) {
        if let Some(session) = self.game.session_mut(id) {
            session.ping = Some(ms);
        }
    }

    // ---------- чат ----------

    fn push_chat(&mut self, mut message: J, except: Option<&str>) {
        message.push("id", self.next_chat);
        message.push("at", wall_ms());
        self.next_chat += 1;
        self.chat.push_back(message.clone());
        if self.chat.len() > CHAT_HISTORY {
            self.chat.pop_front();
        }
        self.broadcast(&obj! { "type" => "chat", "message" => message }, except);
    }

    /// Сообщение от сервера, без никнейма.
    pub fn system(&mut self, text: String, except: Option<&str>) {
        self.push_chat(obj! { "kind" => "system", "text" => text }, except);
    }

    pub fn send_chat(&mut self, id: &str, text: Option<&str>, now: f64) -> Result<(), String> {
        let member = self.member_mut(id).ok_or("Вы не в комнате")?;
        let text = text.map(js_trim).filter(|t| !t.is_empty()).ok_or("Пустое сообщение")?;
        let text = clean_text(text, 1, MAX_CHAT_LENGTH).ok_or_else(|| format!("Сообщение — до {MAX_CHAT_LENGTH} символов, обычный текст"))?;
        if member.last_chat_at.is_some_and(|at| now - at < CHAT_INTERVAL_SECONDS) {
            return Err("Не чаще одного сообщения в секунду".into());
        }
        member.last_chat_at = Some(now);
        let message = obj! { "kind" => "player", "playerId" => &member.id, "nickname" => member.nickname.clone(), "text" => text.to_owned() };
        self.push_chat(message, None);
        Ok(())
    }

    // ---------- уход ----------

    /// Host исключает игрока — и того, кто без связи. Вернуться нельзя, пока комната открыта.
    pub fn kick(&mut self, id: &str, reason: Option<&J>) -> Result<(), String> {
        if id == &**self.host_id() {
            return Err("Себя исключить нельзя".into());
        }
        let member = self.members.iter().find(|m| &*m.id == id).ok_or("Такого игрока нет в комнате")?;
        let is_blank = |r: &J| r.is_null() || r.str().is_some_and(|t| js_trim(t).is_empty());
        let reason = match reason.filter(|r| !is_blank(r)) {
            None => DEFAULT_KICK_REASON,
            Some(raw) => raw
                .str()
                .and_then(|t| clean_text(js_trim(t), 1, MAX_KICK_REASON))
                .ok_or_else(|| format!("Причина — до {MAX_KICK_REASON} символов, обычный текст"))?,
        };
        if let Some(outbox) = member.outbox() {
            outbox.send(&obj! { "type" => "room.kicked", "reason" => reason.to_owned() });
        }
        self.banned.insert(member.token_hash.clone());
        self.remove(&member.id.clone(), Left::Kicked);
        Ok(())
    }

    /// Гость уходит: персонаж исчезает, коробка остаётся на полу, швабра — в кабинете.
    fn remove(&mut self, id: &Id, why: Left) {
        let Some(index) = self.members.iter().position(|m| m.id == *id) else { return };
        let member = self.members.remove(index);
        if !member.is_reserved() {
            self.game.remove_session(id);
        }
        let (reason, text) = match why {
            Left::Himself => ("left", "вышел из комнаты"),
            Left::Timeout => ("timeout", "не вернулся"),
            Left::Kicked => ("kicked", "исключён из комнаты"),
        };
        self.broadcast(&obj! { "type" => "player.left", "playerId" => id, "nickname" => member.nickname.clone(), "reason" => reason }, None);
        self.system(format!("{} {text}", member.nickname), None);
    }

    /// Игрок вышел сам. Host — комната закрывается сразу.
    pub fn leave(&mut self, id: &Id) {
        if id == self.host_id() {
            self.close_for("Host закрыл комнату", Some(id));
        } else {
            self.remove(id, Left::Himself);
        }
    }

    pub fn close(&mut self, reason: &'static str) {
        self.close_for(reason, None);
    }

    /// Ошибка в комнате: клиент Host не переносит её состояние в одиночную игру.
    pub fn close_broken(&mut self) {
        self.is_broken = true;
        self.close("Ошибка сервера");
    }

    fn close_for(&mut self, reason: &'static str, except: Option<&str>) {
        if self.is_closed {
            return;
        }
        self.is_closed = true;
        self.requests.drain(..).for_each(|(_, guest)| guest.outbox.send(&join_rejected(reason)));
        let mut message = obj! { "type" => "room.closed", "reason" => reason };
        if self.is_broken {
            message.push("broken", true);
        }
        self.broadcast(&message, except);
    }

    // ---------- игра ----------

    pub fn push_input(&mut self, id: &str, seq: i64, intent: Intent) {
        let Some(member) = self.member_mut(id) else { return };
        member.inputs.push_back(Input { seq, intent });
        while member.inputs.len() > MAX_QUEUED_INPUTS {
            let (Some(a), Some(b)) = (member.inputs.pop_front(), member.inputs.pop_front()) else { break };
            member.inputs.push_front(merge(a, b));
        }
    }

    /// Команда выполняется сразу, в порядке прихода: первый допустимый запрос побеждает.
    pub fn command(&mut self, id: &Id, message: &J) -> J {
        let text = |key: &str| message.get(key).and_then(J::str);
        self.game.execute(id, text("commandId"), text("action"), message.get("payload"))
    }

    /// Один шаг, 1/20 секунды.
    pub fn step(&mut self, now: f64) {
        self.expire(now);
        if self.is_closed {
            return;
        }
        if matches!(self.paused, Some(Pause::Overload { until }) if now >= until) {
            self.unpause();
        }
        let is_paused = self.paused.is_some();
        let mut intents = Vec::with_capacity(self.game.sessions.len());
        for session in &mut self.game.sessions {
            let Some(member) = self.members.iter_mut().find(|m| m.id == session.id) else {
                intents.push(Intent::default());
                continue;
            };
            let seq = if is_paused {
                // Ввод подтверждается, чтобы предсказание у игрока не копилось.
                member.owed = 0;
                member.inputs.drain(..).next_back().map(|input| input.seq)
            } else {
                let (seq, intent) = member.next_intent();
                intents.push(intent);
                session.input_owed = member.owed;
                seq
            };
            session.input_seq = seq.unwrap_or(session.input_seq);
        }
        if !is_paused {
            self.game.update(TICK_SECONDS, &intents);
        }
        self.tick += 1;
        if self.tick.is_multiple_of(STATE_EVERY_TICKS) {
            self.send_state();
        }
    }

    /// Время вышло: гость уходит, без Host комната закрывается.
    fn expire(&mut self, now: f64) {
        let is_expired = |m: &Member| m.away_until().is_some_and(|until| now >= until);
        if is_expired(self.host()) {
            return self.close("Host не вернулся");
        }
        let expired: Vec<Id> = self.members.iter().filter(|m| is_expired(m)).map(|m| m.id.clone()).collect();
        expired.iter().for_each(|id| self.remove(id, Left::Timeout));
    }

    /// Состояние с номером: изменения — тем, у кого есть прошлое, целиком — остальным и всем раз в полминуты.
    fn send_state(&mut self) {
        let state = self.game.net_state();
        self.state_seq += 1;
        let seq = self.state_seq;
        let previous = self.last_state.take().filter(|_| !seq.is_multiple_of(FULL_STATE_EVERY));
        let mut full = None;
        let mut changes = None;
        for member in &mut self.members {
            let Link::Online(outbox) = &member.link else { continue };
            let text = match &previous {
                Some(previous) if !member.need_full => changes.get_or_insert_with(|| {
                    let delta = delta::diff(previous, &state).unwrap_or_else(|| obj! { "$o" => obj! {} });
                    Utf8Bytes::from(format!(r#"{{"type":"state","seq":{seq},"base":{},"delta":{delta}}}"#, seq - 1))
                }),
                _ => full.get_or_insert_with(|| Utf8Bytes::from(format!(r#"{{"type":"state","seq":{seq},"full":{state}}}"#))),
            };
            outbox.text(text.clone());
            member.need_full = false;
        }
        self.last_state = Some(state);
    }
}

/// Строка списка комнат.
pub struct Listing {
    pub code: String,
    pub name: String,
    pub host: String,
    pub players: usize,
    pub day: i64,
    is_locked: bool,
}

impl Listing {
    pub fn to_json(&self) -> J {
        obj! {
            "code" => self.code.clone(),
            "name" => self.name.clone(),
            "host" => self.host.clone(),
            "players" => self.players,
            "max" => MAX_PLAYERS,
            "day" => self.day,
            "locked" => self.is_locked,
        }
    }
}

fn join_request(id: &str, guest: &Request) -> J {
    obj! { "type" => "join.request", "requestId" => id.to_owned(), "nickname" => guest.nickname.clone() }
}

fn join_rejected(reason: &'static str) -> J {
    obj! { "type" => "join.rejected", "reason" => reason }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::json;

    type Inbox = mpsc::Receiver<Out>;

    fn outbox(conn: u64) -> (Outbox, Inbox) {
        let (queue, inbox) = mpsc::channel(1000);
        (Outbox { conn, queue, waiting: Arc::default(), kill: Arc::new(Notify::new()) }, inbox)
    }

    #[test]
    fn slow_player_does_not_fill_memory() {
        let (outbox, mut inbox) = outbox(1);
        let big = || Utf8Bytes::from("x".repeat(MAX_WAITING_BYTES / 2));
        outbox.text(big());
        outbox.text(big());
        outbox.text("x".into());
        assert_eq!(std::iter::from_fn(|| inbox.try_recv().ok()).count(), 2, "лишнее в очередь не попало");
        assert!(futures_util::FutureExt::now_or_never(outbox.kill.notified()).is_some(), "соединение обрывается");
    }

    /// Всё, что пришло соединению с прошлого раза.
    fn read(inbox: &mut Inbox) -> Vec<J> {
        let texts = std::iter::from_fn(|| inbox.try_recv().ok());
        texts.filter_map(|out| if let Out::Text(text) = out { json::parse(&text).ok() } else { None }).collect()
    }

    fn kinds(messages: &[J]) -> Vec<&str> {
        messages.iter().filter_map(|m| m.get("type")?.str()).collect()
    }

    fn save() -> J {
        Game::new(Rng::seeded(1), "p1".into()).serialize()
    }

    fn open(settings: &str) -> (Room, Inbox) {
        let (outbox, inbox) = outbox(1);
        let host = Host { nickname: "Аня".into(), token_hash: sha256_hex("аня"), outbox: Some(outbox) };
        let settings = Settings::clean(Some(&json::parse(settings).unwrap())).ok().unwrap();
        (Room::new("ABCDEF".into(), &save(), host, settings, None, 0.0).ok().unwrap(), inbox)
    }

    fn guest(conn: u64, name: &str) -> (Request, Inbox) {
        let (outbox, inbox) = outbox(conn);
        (Request { nickname: name.into(), token_hash: sha256_hex(name), outbox }, inbox)
    }

    /// Гость просится, Host впускает.
    fn enter(room: &mut Room, conn: u64, name: &str) -> (Id, Inbox) {
        let (guest, inbox) = guest(conn, name);
        let Ok(Joined::Waiting(request)) = room.request_join(guest, None, "a", 0.0) else { panic!("не попросился") };
        (room.answer_join(&request, true).unwrap().unwrap().player, inbox)
    }

    fn denied(room: &mut Room, name: &str, password: Option<&str>, now: f64) -> &'static str {
        room.request_join(guest(9, name).0, password, "a", now).err().map_or("вошёл", |d| d.code)
    }

    #[test]
    fn host_decides_who_enters() {
        let (mut room, mut host) = open("{}");
        let (asked, mut boris) = guest(2, "Борис");
        let Ok(Joined::Waiting(request)) = room.request_join(asked, None, "a", 0.0) else { panic!() };
        assert_eq!(read(&mut host).last().unwrap().to_string(), r#"{"type":"join.request","requestId":"r1","nickname":"Борис"}"#);
        assert!(room.has_request(&request, 2) && !room.has_request(&request, 3));
        room.answer_join(&request, false).unwrap();
        assert_eq!(kinds(&read(&mut boris)), ["join.rejected"]);
        assert!(room.answer_join(&request, true).is_err());

        let (id, mut boris) = enter(&mut room, 2, "Борис");
        assert_eq!((&*id, room.game.sessions[1].order), ("p2", 1));
        let messages = read(&mut boris);
        assert_eq!(kinds(&messages), ["join.accepted", "chat"]);
        assert_eq!(messages[1].get("message").unwrap().get("text").unwrap().str(), Some("Борис вошёл в комнату"));
        assert_eq!(kinds(&read(&mut host)), ["join.request", "player.joined", "chat"]);
    }

    #[test]
    fn password_is_locked_after_five_mistakes() {
        let (mut room, _host) = open(r#"{"password":"секрет"}"#);
        assert_eq!(room.request_join(guest(2, "Борис").0, None, "a", 0.0).err().unwrap().reason, "Нужен пароль");
        for _ in 0..3 {
            assert_eq!(denied(&mut room, "Борис", Some("нет"), 0.0), "PASSWORD");
        }
        assert_eq!(denied(&mut room, "Борис", Some("нет"), 0.0), "PASSWORD_LOCKED");
        assert_eq!(denied(&mut room, "Борис", Some("секрет"), 59.0), "PASSWORD_LOCKED");
        assert_eq!(denied(&mut room, "Борис", Some("нет"), 61.0), "PASSWORD");
        assert_eq!(denied(&mut room, "Борис", Some("секрет"), 61.0), "вошёл");
    }

    #[test]
    fn full_closed_and_banned() {
        let (mut room, _host) = open("{}");
        let guests: Vec<_> = (2..=8).map(|n| enter(&mut room, n, &format!("Гость {n}"))).collect();
        assert_eq!(denied(&mut room, "Лишний", None, 0.0), "FULL");
        room.kick(&guests[0].0, Some(&"спам".into())).unwrap();
        assert!(!room.is_linked(&guests[0].0, 2) && room.game.sessions.len() == 7);
        assert_eq!(denied(&mut room, "Гость 2", None, 0.0), "BANNED");
        assert!(room.kick("p1", None).is_err() && room.kick("p2", None).is_err());
        room.update_settings(Settings { accepting: Some(false), ..Settings::default() });
        assert_eq!(denied(&mut room, "Лишний", None, 0.0), "NOT_ACCEPTING");
    }

    #[test]
    fn lost_guest_has_thirty_seconds() {
        let (mut room, mut host) = open("{}");
        let (id, _inbox) = enter(&mut room, 2, "Борис");
        room.disconnect(&id, 7, 10.0); // не его соединение
        assert!(room.is_linked(&id, 2));
        room.disconnect(&id, 2, 10.0);
        room.step(39.9);
        assert!(room.resume(&id, "чужой", outbox(3).0, 39.9).is_err());
        let (back, mut inbox) = outbox(3);
        room.resume(&id, &sha256_hex("Борис"), back, 39.9).unwrap();
        assert_eq!(kinds(&read(&mut inbox)), ["room.resumed"]);
        room.step(100.0);
        assert!(room.is_linked(&id, 3));
        read(&mut host);
        room.disconnect(&id, 3, 100.0);
        room.step(130.0);
        assert!(room.members.len() == 1 && room.game.sessions.len() == 1);
        assert_eq!(kinds(&read(&mut host)), ["player.offline", "chat", "player.left", "chat"]);
    }

    #[test]
    fn room_closes_without_host() {
        let (mut room, _host) = open("{}");
        let (_, mut boris) = enter(&mut room, 2, "Борис");
        room.game.session_mut("p2").unwrap().computer_open = true;
        room.disconnect("p1", 1, 0.0);
        assert!(!room.game.sessions[1].computer_open);
        room.step(29.0);
        assert!(!room.is_closed);
        room.step(30.0);
        assert!(room.is_closed);
        let last = read(&mut boris).pop().unwrap().to_string();
        assert_eq!(last, r#"{"type":"room.closed","reason":"Host не вернулся"}"#);
    }

    #[test]
    fn restored_room_waits_for_its_players() {
        let (mut room, _host) = open(r#"{"name":"Лавка","visibility":"public","password":"секрет"}"#);
        enter_with_password(&mut room, 2, "Борис", "секрет");
        room.send_chat("p2", Some(" привет "), 5.0).unwrap();
        assert!(room.send_chat("p2", Some("ещё"), 5.5).is_err());
        let meta = json::parse(&room.meta().to_string()).unwrap();
        assert!(!meta.to_string().contains("секрет"));

        let restore = Restore::from_meta(&meta).unwrap();
        let host = Host { nickname: "Аня".into(), token_hash: sha256_hex("аня"), outbox: None };
        let mut room = Room::new("ABCDEF".into(), &save(), host, Settings::default(), Some(restore), 0.0).ok().unwrap();
        assert!(room.waits_for_host() && room.game.sessions.len() == 1);
        // Борис входит на прежнее место без пароля и Host, магазин пока стоит.
        let (asked, mut boris) = guest(5, "Борис");
        assert!(matches!(room.request_join(asked, None, "a", 1.0), Ok(Joined::Entered(id)) if &*id == "p2"));
        assert_eq!(read(&mut boris)[0].get("paused").unwrap().str(), Some("host"));
        let x = room.game.sessions[1].player.x;
        room.push_input("p2", 7, Intent { direction: (1.0, 0.0), ..Intent::default() });
        room.step(2.0);
        assert!(room.game.sessions[1].player.x == x && room.game.sessions[1].input_seq == 7);
        room.resume("p1", &sha256_hex("аня"), outbox(6).0, 3.0).unwrap();
        assert!(!room.waits_for_host());
        let text = room.chat.iter().find(|m| m.get("kind").and_then(J::str) == Some("player")).unwrap().get("text").unwrap().str();
        assert_eq!(text, Some("привет"));
        assert_eq!(room.next_session, 3);
    }

    fn enter_with_password(room: &mut Room, conn: u64, name: &str, password: &str) {
        let Ok(Joined::Waiting(request)) = room.request_join(guest(conn, name).0, Some(password), "a", 0.0) else { panic!() };
        room.answer_join(&request, true).unwrap();
    }

    #[test]
    fn broken_meta_is_refused() {
        let restore = |text: &str| Restore::from_meta(&json::parse(text).unwrap());
        assert!(restore("{}").is_none() && restore(r#"{"hostId":"p0","nextSession":2}"#).is_none());
        let hash = sha256_hex("x");
        let meta = format!(
            r#"{{"hostId":"p1","nextSession":2,"guests":[{{"playerId":"p1","nickname":"а","tokenHash":"{hash}"}},{{"playerId":"p9","nickname":"б","tokenHash":"{hash}"}},{{"playerId":"p3","nickname":"в","tokenHash":"?"}}],"chat":[{{"id":5,"kind":"system","text":"x"}},{{"id":6,"kind":"?","text":"x"}}]}}"#
        );
        let restore = restore(&meta).unwrap();
        assert_eq!(restore.guests.iter().map(|g| &*g.id).collect::<Vec<_>>(), ["p9"]);
        assert_eq!((restore.next_session, restore.next_chat, restore.chat.len()), (10, 6, 1));
    }

    #[test]
    fn late_input_does_not_move_twice() {
        let (mut room, _host) = open("{}");
        let walk = |x: f64| Intent { direction: (x, 0.0), take_pressed: true, ..Intent::default() };
        room.push_input("p1", 1, walk(1.0));
        let member = &mut room.members[0];
        assert_eq!(member.next_intent().1.direction, (1.0, 0.0));
        // Ввода нет: движение продолжается, нажатие — нет.
        let (seq, intent) = member.next_intent();
        assert!(seq.is_none() && intent.direction == (1.0, 0.0) && !intent.take_pressed && member.owed == 1);
        // Опоздавший: нажатие засчитано, движение уже сделано.
        member.inputs.push_back(Input { seq: 2, intent: walk(1.0) });
        let (seq, intent) = member.next_intent();
        assert!(seq == Some(2) && intent.direction == (0.0, 0.0) && intent.take_pressed && member.owed == 0);
        for seq in 3..=20 {
            room.push_input("p1", seq, walk(0.5));
        }
        assert!(room.members[0].inputs.len() == MAX_QUEUED_INPUTS && room.members[0].inputs[0].seq == 11);
    }

    #[test]
    fn overload_pauses_and_goes_on() {
        let (mut room, mut host) = open("{}");
        assert!((0..199).all(|_| !room.note_step_time(60.0, 0.0)));
        assert!(room.note_step_time(60.0, 0.0));
        room.step(9.0);
        assert!(room.paused.is_some());
        room.step(10.0);
        assert!(room.paused.is_none());
        assert_eq!(kinds(&read(&mut host)), ["room.paused", "chat", "room.unpaused", "chat", "state"]);
    }

    #[test]
    fn states_are_numbered() {
        let (mut room, mut host) = open("{}");
        (0..6).for_each(|_| room.step(0.0));
        let states = read(&mut host);
        assert!(states[0].get("full").is_some() && states[1].get("base").unwrap().int() == Some(1) && states[2].get("delta").is_some());
        room.request_full("p1");
        (0..2).for_each(|_| room.step(0.0));
        let state = read(&mut host).remove(0);
        assert!(state.get("full").is_some() && state.get("seq").unwrap().int() == Some(4));
    }

    #[test]
    fn settings_rules() {
        let reason = |text: &str| Settings::clean(Some(&json::parse(text).unwrap())).err().unwrap_or_default();
        assert_eq!(reason(r#"{"name":"  ","password":"","accepting":true,"visibility":"public"}"#), "");
        assert_eq!(reason(r#"{"name":"1234567890123456789012345"}"#), "Название — до 24 символов, обычный текст");
        assert_eq!(reason(r#"{"password":"123"}"#), "Пароль — от 4 до 20 символов");
        assert_eq!(reason(r#"{"visibility":1}"#), "Неверная видимость");
        assert_eq!(reason(r#"{"accepting":1}"#), "Неверная настройка");
    }
}
