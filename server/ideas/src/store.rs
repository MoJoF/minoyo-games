//! Предложения: в памяти и в файле ideas.json. Каждое изменение сразу пишется на диск.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

const MAX_IDEAS: usize = 3000;
/// Столько ждут решения хозяина; дальше новые не принимаются, пока он не разберёт эти.
const MAX_NEW: usize = 500;
const MIN_CHARS: usize = 3;
const MAX_CHARS: usize = 300;

const NOT_SAVED: &str = "Сервер не смог сохранить. Попробуйте позже";

#[derive(Clone, Copy, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    /// Ждёт решения, всем не видно.
    New,
    /// Видно всем.
    Shown,
    Planned,
    Doing,
    Done,
    /// Хозяин спрятал, но не удалил.
    Hidden,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Idea {
    pub id: u64,
    pub text: String,
    pub status: Status,
    /// Когда предложили: миллисекунды Unix.
    pub at: u64,
}

#[derive(Clone, Default, Serialize, Deserialize)]
struct Data {
    last_id: u64,
    ideas: Vec<Idea>,
}

pub struct Store {
    file: PathBuf,
    data: Data,
}

/// Текст без управляющих и невидимых знаков, с одиночными пробелами.
pub fn clean(text: &str) -> Result<String, &'static str> {
    let visible: String = text
        .chars()
        .map(|c| if c.is_whitespace() { ' ' } else { c })
        .filter(|c| !c.is_control() && !matches!(c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{206f}' | '\u{feff}'))
        .collect();
    let text = visible.split(' ').filter(|w| !w.is_empty()).collect::<Vec<_>>().join(" ");
    match text.chars().count() {
        n if n < MIN_CHARS => Err("Напишите хотя бы пару слов"),
        n if n > MAX_CHARS => Err("Слишком длинно: можно до 300 знаков"),
        _ => Ok(text),
    }
}

impl Store {
    /// Нет файла — предложений ещё не было. Испорченный файл — ошибка: молча начать заново значило бы всё потерять.
    pub fn open(dir: &Path) -> std::io::Result<Store> {
        std::fs::create_dir_all(dir)?;
        let file = dir.join("ideas.json");
        let data = match std::fs::read(&file) {
            Ok(bytes) => serde_json::from_slice(&bytes)?,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Data::default(),
            Err(e) => return Err(e),
        };
        Ok(Store { file, data })
    }

    /// Сначала диск, потом память: не записалось — ничего не изменилось.
    fn save(&mut self, data: Data) -> Result<(), &'static str> {
        let write = || -> std::io::Result<()> {
            let temp = self.file.with_extension("tmp");
            let mut f = std::fs::File::create(&temp)?;
            std::io::Write::write_all(&mut f, &serde_json::to_vec(&data)?)?;
            f.sync_all()?;
            std::fs::rename(&temp, &self.file)
        };
        write().map_err(|e| {
            tracing::error!("не удалось записать предложения: {e}");
            NOT_SAVED
        })?;
        self.data = data;
        Ok(())
    }

    pub fn add(&mut self, text: String, at: u64) -> Result<(), &'static str> {
        let same = text.to_lowercase();
        // Такое уже ждёт решения: второй раз хозяину его не показываем.
        if self.data.ideas.iter().any(|i| i.status == Status::New && i.text.to_lowercase() == same) {
            return Ok(());
        }
        if self.data.ideas.len() >= MAX_IDEAS || self.data.ideas.iter().filter(|i| i.status == Status::New).count() >= MAX_NEW {
            return Err("Предложений уже очень много. Загляните позже");
        }
        let mut data = self.data.clone();
        data.last_id += 1;
        data.ideas.push(Idea { id: data.last_id, text, status: Status::New, at });
        self.save(data)
    }

    pub fn change(&mut self, id: u64, status: Option<Status>, text: Option<String>) -> Result<(), &'static str> {
        let mut data = self.data.clone();
        let idea = data.ideas.iter_mut().find(|i| i.id == id).ok_or("Такого предложения уже нет")?;
        if let Some(status) = status { idea.status = status; }
        if let Some(text) = text { idea.text = text; }
        self.save(data)
    }

    pub fn delete(&mut self, id: u64) -> Result<(), &'static str> {
        let mut data = self.data.clone();
        data.ideas.retain(|i| i.id != id);
        self.save(data)
    }

    /// Все, свежие сверху.
    pub fn all(&self) -> Vec<&Idea> {
        self.data.ideas.iter().rev().collect()
    }

    /// Что видно всем: сначала то, что уже делается, потом планы, просто идеи и готовое.
    pub fn public(&self) -> Vec<&Idea> {
        let order = |s: Status| [Status::Doing, Status::Planned, Status::Shown, Status::Done].iter().position(|o| *o == s);
        let mut list: Vec<_> = self.data.ideas.iter().rev().filter(|i| order(i.status).is_some()).collect();
        list.sort_by_key(|i| order(i.status));
        list
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("ideas-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn text_is_cleaned() {
        assert_eq!(clean("  Гонки\n\tна \u{202e}льду\0 ").unwrap(), "Гонки на льду");
        assert!(clean(" \u{200b} я ").is_err() && clean(&"а".repeat(301)).is_err());
        assert!(clean(&"а".repeat(300)).is_ok());
    }

    #[test]
    fn survives_restart_and_never_reuses_numbers() {
        let d = dir("restart");
        let mut s = Store::open(&d).unwrap();
        for t in ["Первая", "Вторая", "вторая", "Третья"] { s.add(t.into(), 1).unwrap(); }
        assert_eq!(s.all().len(), 3, "повтор не записан");
        assert!(s.public().is_empty(), "новые видит только хозяин");
        s.change(1, Some(Status::Done), None).unwrap();
        s.change(2, Some(Status::Doing), Some("Вторая!".into())).unwrap();
        s.delete(3).unwrap();
        let mut s = Store::open(&d).unwrap();
        assert_eq!(s.public().iter().map(|i| i.text.as_str()).collect::<Vec<_>>(), ["Вторая!", "Первая"]);
        s.add("Четвёртая".into(), 1).unwrap();
        assert_eq!(s.all()[0].id, 4);
        assert!(s.change(3, Some(Status::Shown), None).is_err());
    }

    #[test]
    fn broken_file_is_not_overwritten() {
        let d = dir("broken");
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("ideas.json"), "{").unwrap();
        assert!(Store::open(&d).is_err());
    }
}
