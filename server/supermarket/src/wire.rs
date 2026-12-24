//! Протокол: константы, проверка сообщений и текста от клиента, токены и коды.
//! Общие с клиентом правила — supermarket/client/src/net/protocol.js.
//!
//! Сообщения — JSON `{ type, … }`. Клиенту не верим ни в чём: игрок и комната определяются соединением,
//! поля проверяются, лишнее отбрасывается.

use sha2::{Digest, Sha256};

use crate::json::{self, J};
use crate::sim::interaction::Press;
use crate::sim::math::sign;
use crate::sim::world::tile;
use crate::sim::Intent;

/// Клиент и сервер разных версий не играют вместе.
pub const PROTOCOL_VERSION: i64 = 6;

/// Наибольшее сообщение клиента: магазин Host с запасом.
pub const MAX_MESSAGE_BYTES: usize = 2 * 1024 * 1024;
/// Наибольшее обычное сообщение — всё, кроме room.open.
const MAX_SMALL_MESSAGE_BYTES: usize = 16 * 1024;

const MAX_NICKNAME_LENGTH: usize = 16;
pub const MAX_SHOP_NAME: usize = 24;
pub const PASSWORD_MIN: usize = 4;
pub const PASSWORD_MAX: usize = 20;
pub const MAX_CHAT_LENGTH: usize = 300;
pub const MAX_KICK_REASON: usize = 100;
const MAX_POINT_ID_LENGTH: usize = 80;

// ---------- текст ----------

/// Пробел с точки зрения JavaScript (trim и \s).
pub fn is_js_space(c: char) -> bool {
    (c.is_whitespace() && c != '\u{85}') || c == '\u{feff}'
}

pub fn js_trim(text: &str) -> &str {
    text.trim_matches(is_js_space)
}

/// Длина строки, как её считает JavaScript.
pub fn js_length(text: &str) -> usize {
    text.encode_utf16().count()
}

/// Первые max единиц UTF-16; пара, которая не влезла целиком, отбрасывается.
pub fn truncate_utf16(text: &str, max: usize) -> &str {
    let mut units = 0;
    for (at, c) in text.char_indices() {
        units += c.len_utf16();
        if units > max {
            return &text[..at];
        }
    }
    text
}

/// Текст игрока: длина в символах, без управляющих, разделителей строк и знаков направления — ими можно
/// перевернуть чужой текст в чате.
pub fn clean_text(text: &str, min: usize, max: usize) -> Option<&str> {
    let is_bad = |c: char| matches!(c, '\u{0}'..='\u{1f}' | '\u{7f}'..='\u{9f}' | '\u{2028}'..='\u{202e}');
    ((min..=max).contains(&text.chars().count()) && !text.contains(is_bad)).then_some(text)
}

pub fn clean_nickname(value: Option<&J>) -> Option<&str> {
    let name = js_trim(value?.str()?);
    let is_bad = |c: char| matches!(c, '\u{0}'..='\u{1f}' | '\u{7f}');
    ((1..=MAX_NICKNAME_LENGTH).contains(&js_length(name)) && !name.contains(is_bad)).then_some(name)
}

// ---------- сообщения ----------

/// Разбор сообщения; ошибка — код для клиента.
pub fn parse_message(text: &str) -> Result<J, &'static str> {
    if text.len() > MAX_MESSAGE_BYTES {
        return Err("TOO_LARGE");
    }
    let message = json::parse(text).map_err(|_| "BAD_JSON")?;
    match message.get("type").and_then(J::str) {
        None => Err("BAD_MESSAGE"),
        Some(kind) if kind != "room.open" && text.len() > MAX_SMALL_MESSAGE_BYTES => Err("TOO_LARGE"),
        Some(_) => Ok(message),
    }
}

/// Намерение игрока на шаг.
pub fn clean_intent(raw: Option<&J>) -> Option<Intent> {
    let raw = raw?;
    let point = |key: &str| {
        let value = raw.get(key)?;
        Some((value.get("x")?.num()?, value.get("y")?.num()?))
    };
    let flag = |key: &str| raw.get(key).and_then(J::bool).unwrap_or(false);
    let (x, y) = point("move")?;
    let (nav_x, nav_y) = point("nav").unwrap_or_default();
    let cell = |value: &J, key: &str| i32::try_from(value.get(key)?.int()?).ok();
    let point_id = raw.get("pointId").and_then(J::str).filter(|id| js_length(id) <= MAX_POINT_ID_LENGTH);
    Some(Intent {
        direction: (x.clamp(-1.0, 1.0), y.clamp(-1.0, 1.0)),
        press: Press {
            pressed: flag("interactPressed"),
            held: flag("interactHeld"),
            switch_dir: raw.get("switchDir").and_then(J::num).map_or(0.0, sign),
            nav: (sign(nav_x), sign(nav_y)),
            point_id: point_id.map(str::to_owned),
            point_click: flag("pointClick"),
        },
        take_pressed: flag("takePressed"),
        take_held: flag("takeHeld"),
        drop_pressed: flag("dropPressed"),
        undo_pressed: flag("undoPressed"),
        redo_pressed: flag("redoPressed"),
        build_tile: raw.get("buildTile").and_then(|t| Some(tile(cell(t, "col")?, cell(t, "row")?))),
    })
}

/// Адрес сайта из списка: `http://localhost:*` — любой порт. Программа без Origin (не браузер) проходит:
/// проверка защищает от чужих сайтов, которые открыли бы игру в браузере игрока.
pub fn is_allowed_origin(origin: Option<&str>, allowed: &[String]) -> bool {
    let Some(origin) = origin.filter(|_| !allowed.is_empty()) else { return true };
    allowed.iter().any(|rule| match rule.strip_suffix(":*") {
        Some(base) => origin.strip_prefix(base).is_some_and(|rest| {
            rest.is_empty() || rest.strip_prefix(':').is_some_and(|port| !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit()))
        }),
        None => origin == rule,
    })
}

pub fn parse_origins(text: &str) -> Vec<String> {
    text.split(',').map(|s| s.trim().trim_end_matches('/').to_owned()).filter(|s| !s.is_empty()).collect()
}

// ---------- токены, хеши и коды ----------

const CODE_LENGTH: usize = 6;
/// Без похожих: 0 и O, 1 и I.
const CODE_ALPHABET: &[u8; 32] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TOKEN_ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const TOKEN_LENGTH: usize = 32;

/// Случайная строка из алфавита, длина которого — степень двойки: тогда все знаки равновероятны.
fn random_text(length: usize, alphabet: &[u8]) -> String {
    debug_assert!(alphabet.len().is_power_of_two());
    let mut bytes = vec![0; length];
    getrandom::fill(&mut bytes).expect("нет системных случайных чисел");
    bytes.iter().map(|b| alphabet[*b as usize % alphabet.len()] as char).collect()
}

/// Ключ игрока, 192 бита: по нему игрока узнают после обрыва связи и перезапуска сервера.
pub fn new_token() -> String {
    random_text(TOKEN_LENGTH, TOKEN_ALPHABET)
}

pub fn is_token(text: &str) -> bool {
    text.len() == TOKEN_LENGTH && text.bytes().all(|b| TOKEN_ALPHABET.contains(&b))
}

pub fn new_code() -> String {
    random_text(CODE_LENGTH, CODE_ALPHABET)
}

pub fn is_code(text: &str) -> bool {
    text.len() == CODE_LENGTH && text.bytes().all(|b| CODE_ALPHABET.contains(&b))
}

/// SHA-256 в шестнадцатеричном виде: сами токены и пароли сервер не хранит.
pub fn sha256_hex(text: &str) -> String {
    Sha256::digest(text).iter().map(|b| format!("{b:02x}")).collect()
}

pub fn is_sha256_hex(text: &str) -> bool {
    text.len() == 64 && text.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// Сравнение за постоянное время: по задержке ответа нельзя подбирать хеш по знаку.
pub fn same_secret(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0, |diff, (x, y)| diff | (x ^ y)) == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_rules() {
        assert_eq!(clean_text("привет", 1, 6), Some("привет"));
        assert_eq!(clean_text("🙂🙂", 1, 2), Some("🙂🙂"));
        assert_eq!(clean_text("", 1, 6), None);
        assert_eq!(clean_text("а\u{202e}б", 1, 6), None);
        assert_eq!(js_trim("\u{feff} Аня\u{a0}"), "Аня");
        let nickname = |text: &'static str| clean_nickname(Some(&text.into())).map(str::to_owned);
        assert_eq!(nickname("  Аня "), Some("Аня".into()));
        assert_eq!(nickname("1234567890123456"), Some("1234567890123456".into()));
        assert_eq!(nickname("12345678901234567"), None);
        assert_eq!(nickname("   "), None);
        assert_eq!(truncate_utf16("аб🙂", 3), "аб");
    }

    #[test]
    fn origins() {
        let allowed = parse_origins("https://minoyo-games.pages.dev/, http://localhost:*");
        let ok = |origin| is_allowed_origin(Some(origin), &allowed);
        assert!(ok("https://minoyo-games.pages.dev"));
        assert!(ok("http://localhost") && ok("http://localhost:5173"));
        assert!(!ok("http://localhost:5173.evil.com") && !ok("http://localhost:") && !ok("http://localhost.evil.com"));
        assert!(!ok("https://evil.com"));
        assert!(is_allowed_origin(None, &allowed) && is_allowed_origin(Some("https://evil.com"), &[]));
    }

    #[test]
    fn secrets() {
        assert!(is_token(&new_token()) && new_token() != new_token());
        assert!(is_code(&new_code()));
        assert!(is_sha256_hex(&sha256_hex("пароль")));
        assert!(same_secret("ab", "ab") && !same_secret("ab", "ac") && !same_secret("ab", "abc"));
    }

    #[test]
    fn intent_keeps_only_valid_fields() {
        let intent = |text: &str| clean_intent(Some(&json::parse(text).unwrap()));
        assert!(intent(r#"{}"#).is_none() && intent(r#"{"move":{"x":"1","y":0}}"#).is_none());
        let i = intent(r#"{"move":{"x":5,"y":-0.5},"interactPressed":1,"takeHeld":true,"nav":{"x":-3,"y":0},"buildTile":{"col":1.5,"row":2}}"#).unwrap();
        assert_eq!(i.direction, (1.0, -0.5));
        assert_eq!(i.press.nav, (-1.0, 0.0));
        assert!(!i.press.pressed && i.take_held && i.build_tile.is_none());
    }

    #[test]
    fn message_limits() {
        assert_eq!(parse_message("{").unwrap_err(), "BAD_JSON");
        assert_eq!(parse_message("[1]").unwrap_err(), "BAD_MESSAGE");
        let big = "x".repeat(MAX_SMALL_MESSAGE_BYTES);
        assert_eq!(parse_message(&format!(r#"{{"type":"chat.send","text":"{big}"}}"#)).unwrap_err(), "TOO_LARGE");
        assert!(parse_message(&format!(r#"{{"type":"room.open","save":"{big}"}}"#)).is_ok());
    }
}
