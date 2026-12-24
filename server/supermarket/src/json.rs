//! JSON, каким его пишет браузер: порядок ключей сохраняется, числа — f64 и печатаются как в JavaScript
//! (`3`, а не `3.0`; `1e-7`; `-0` → `0`). Это нужно для контрольной суммы снимков: её считают от текста.

use std::borrow::Cow;
use std::fmt::{self, Write};
use std::sync::Arc;

use serde::de::{Deserialize, Deserializer, MapAccess, SeqAccess, Visitor};

pub type Key = Cow<'static, str>;

#[derive(Clone, Debug, PartialEq)]
pub enum J {
    Null,
    Bool(bool),
    Num(f64),
    Str(Cow<'static, str>),
    Arr(Vec<J>),
    Obj(Vec<(Key, J)>),
}

/// Объект с постоянными ключами: `obj! { "id" => id, "x" => x }`.
#[macro_export]
macro_rules! obj {
    ($($key:literal => $value:expr),* $(,)?) => {
        $crate::json::J::Obj(vec![$((std::borrow::Cow::Borrowed($key), $crate::json::J::from($value))),*])
    };
}

impl J {
    /// Поле объекта; нет поля или это не объект — None. Повторный ключ: последний главнее, как в JSON.parse.
    pub fn get(&self, key: &str) -> Option<&J> {
        match self {
            J::Obj(fields) => fields.iter().rev().find(|(k, _)| k == key).map(|(_, v)| v),
            _ => None,
        }
    }

    pub fn push(&mut self, key: &'static str, value: impl Into<J>) {
        if let J::Obj(fields) = self {
            fields.push((Cow::Borrowed(key), value.into()));
        }
    }

    pub fn is_null(&self) -> bool {
        matches!(self, J::Null)
    }

    pub fn is_obj(&self) -> bool {
        matches!(self, J::Obj(_))
    }

    pub fn str(&self) -> Option<&str> {
        match self {
            J::Str(s) => Some(s),
            _ => None,
        }
    }

    pub fn bool(&self) -> Option<bool> {
        match self {
            J::Bool(b) => Some(*b),
            _ => None,
        }
    }

    pub fn num(&self) -> Option<f64> {
        match self {
            J::Num(n) if n.is_finite() => Some(*n),
            _ => None,
        }
    }

    /// Целое без потери точности (как Number.isSafeInteger).
    pub fn int(&self) -> Option<i64> {
        const MAX_SAFE: f64 = 9_007_199_254_740_991.0;
        self.num().filter(|n| n.fract() == 0.0 && n.abs() <= MAX_SAFE).map(|n| n as i64)
    }

    pub fn arr(&self) -> Option<&[J]> {
        match self {
            J::Arr(list) => Some(list),
            _ => None,
        }
    }

    pub fn write(&self, out: &mut String) {
        match self {
            J::Null => out.push_str("null"),
            J::Bool(true) => out.push_str("true"),
            J::Bool(false) => out.push_str("false"),
            J::Num(n) => write_number(*n, out),
            J::Str(s) => write_string(s, out),
            J::Arr(list) => {
                out.push('[');
                for (i, item) in list.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    item.write(out);
                }
                out.push(']');
            }
            J::Obj(fields) => {
                out.push('{');
                for (i, (key, value)) in fields.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    write_string(key, out);
                    out.push(':');
                    value.write(out);
                }
                out.push('}');
            }
        }
    }
}

impl fmt::Display for J {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut text = String::new();
        self.write(&mut text);
        f.write_str(&text)
    }
}

fn write_number(n: f64, out: &mut String) {
    let abs = n.abs();
    let _ = if !n.is_finite() {
        out.write_str("null")
    } else if n.fract() == 0.0 && abs < 9e15 {
        write!(out, "{}", n as i64)
    } else if (1e-6..1e21).contains(&abs) {
        write!(out, "{n}")
    } else if abs >= 1e21 {
        write!(out, "{}", format!("{n:e}").replace('e', "e+"))
    } else {
        write!(out, "{n:e}")
    };
}

fn write_string(s: &str, out: &mut String) {
    out.push('"');
    for c in s.chars() {
        let _ = match c {
            '"' => out.write_str("\\\""),
            '\\' => out.write_str("\\\\"),
            '\n' => out.write_str("\\n"),
            '\r' => out.write_str("\\r"),
            '\t' => out.write_str("\\t"),
            '\u{8}' => out.write_str("\\b"),
            '\u{c}' => out.write_str("\\f"),
            c if (c as u32) < 0x20 => write!(out, "\\u{:04x}", c as u32),
            c => out.write_char(c),
        };
    }
    out.push('"');
}

/// Половина суррогатной пары (JavaScript мог обрезать имя посреди эмодзи) заменяется на `\u{fffd}`:
/// сама по себе она не символ, и разбор всего текста споткнулся бы об неё.
pub fn parse(text: &str) -> Result<J, serde_json::Error> {
    serde_json::from_str(text).or_else(|error| match replace_lone_surrogates(text) {
        Some(fixed) => serde_json::from_str(&fixed),
        None => Err(error),
    })
}

fn replace_lone_surrogates(text: &str) -> Option<String> {
    // Код единицы UTF-16, записанной в позиции at как \uXXXX.
    let unit = |at: usize| {
        let hex = text.get(at..at + 6)?.strip_prefix("\\u")?;
        u32::from_str_radix(hex, 16).ok()
    };
    let mut fixed = String::with_capacity(text.len());
    let mut copied = 0;
    let mut at = 0;
    while let Some(found) = text[at..].find('\\') {
        at += found;
        at += match unit(at) {
            Some(0xD800..=0xDBFF) if matches!(unit(at + 6), Some(0xDC00..=0xDFFF)) => 12,
            Some(0xD800..=0xDFFF) => {
                fixed.push_str(&text[copied..at]);
                fixed.push_str("\\ufffd");
                copied = at + 6;
                6
            }
            Some(_) => 6,
            // Обычное экранирование: `\\`, `\"`, `\n`.
            None => 1 + text[at + 1..].chars().next()?.len_utf8(),
        };
    }
    fixed.push_str(&text[copied..]);
    (copied > 0).then_some(fixed)
}

struct JVisitor;

impl<'de> Visitor<'de> for JVisitor {
    type Value = J;

    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("JSON")
    }
    fn visit_unit<E>(self) -> Result<J, E> {
        Ok(J::Null)
    }
    fn visit_bool<E>(self, v: bool) -> Result<J, E> {
        Ok(J::Bool(v))
    }
    fn visit_i64<E>(self, v: i64) -> Result<J, E> {
        Ok(J::Num(v as f64))
    }
    fn visit_u64<E>(self, v: u64) -> Result<J, E> {
        Ok(J::Num(v as f64))
    }
    fn visit_f64<E>(self, v: f64) -> Result<J, E> {
        Ok(J::Num(v))
    }
    fn visit_str<E>(self, v: &str) -> Result<J, E> {
        Ok(J::Str(Cow::Owned(v.to_owned())))
    }
    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<J, A::Error> {
        let mut list = Vec::new();
        while let Some(item) = seq.next_element()? {
            list.push(item);
        }
        Ok(J::Arr(list))
    }
    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<J, A::Error> {
        let mut fields = Vec::new();
        while let Some((key, value)) = map.next_entry::<String, J>()? {
            fields.push((Cow::Owned(key), value));
        }
        Ok(J::Obj(fields))
    }
}

impl<'de> Deserialize<'de> for J {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<J, D::Error> {
        deserializer.deserialize_any(JVisitor)
    }
}

impl From<bool> for J {
    fn from(v: bool) -> J {
        J::Bool(v)
    }
}
impl From<f64> for J {
    fn from(v: f64) -> J {
        J::Num(v)
    }
}
impl From<i64> for J {
    fn from(v: i64) -> J {
        J::Num(v as f64)
    }
}
impl From<i32> for J {
    fn from(v: i32) -> J {
        J::Num(v as f64)
    }
}
impl From<u32> for J {
    fn from(v: u32) -> J {
        J::Num(v as f64)
    }
}
impl From<usize> for J {
    fn from(v: usize) -> J {
        J::Num(v as f64)
    }
}
impl From<&'static str> for J {
    fn from(v: &'static str) -> J {
        J::Str(Cow::Borrowed(v))
    }
}
impl From<String> for J {
    fn from(v: String) -> J {
        J::Str(Cow::Owned(v))
    }
}
impl From<&Arc<str>> for J {
    fn from(v: &Arc<str>) -> J {
        J::Str(Cow::Owned(v.to_string()))
    }
}
impl From<Vec<J>> for J {
    fn from(v: Vec<J>) -> J {
        J::Arr(v)
    }
}
impl<T: Into<J>> From<Option<T>> for J {
    fn from(v: Option<T>) -> J {
        v.map_or(J::Null, Into::into)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_as_in_javascript() {
        let text = |n: f64| J::Num(n).to_string();
        assert_eq!(text(3.0), "3");
        assert_eq!(text(-0.0), "0");
        assert_eq!(text(460.4799999999998), "460.4799999999998");
        assert_eq!(text(0.000001), "0.000001");
        assert_eq!(text(1.5e-7), "1.5e-7");
        assert_eq!(text(1e21), "1e+21");
        assert_eq!(text(1e20), "100000000000000000000");
        assert_eq!(text(f64::NAN), "null");
    }

    #[test]
    fn text_round_trip() {
        let text = r#"{"b":1,"a":[true,null,"\u0001\n\"\\ё"],"c":{"x":-1.25}}"#;
        assert_eq!(parse(text).unwrap().to_string(), text);
    }

    #[test]
    fn lone_surrogates() {
        let name = |text: &str| parse(text).unwrap().str().unwrap().to_owned();
        assert_eq!(name(r#""Аня \ud83d""#), "Аня \u{fffd}");
        assert_eq!(name(r#""\ude42 \ud83d\ude42 \\ud83d""#), "\u{fffd} 🙂 \\ud83d");
        assert!(parse(r#""\ud83d"#).is_err() && parse("\"\\").is_err());
    }
}
