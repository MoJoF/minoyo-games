//! Временные ссылки: через них MCP отдаёт и принимает большие файлы, не пропуская их через разговор.
//!
//! Ключ это 128 случайных бит. Живёт четверть часа, лежит только в памяти.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use axum::http::StatusCode;
use yopix_files::Exported;

use crate::Problem;

const LIFE: Duration = Duration::from_secs(900);
/// Сколько файлов помним и сколько байт они занимают вместе.
const MAX_FILES: usize = 40;
const MAX_BYTES: usize = 48 << 20;

enum Content {
    /// Готовый файл ждёт, пока его заберут.
    Ready(Arc<Exported>),
    /// Ждём, пока файл пришлют.
    Expected,
}

struct Link {
    made: Instant,
    content: Content,
}

pub struct Links {
    base: String,
    kept: Mutex<BTreeMap<String, Link>>,
}

fn size(link: &Link) -> usize {
    match &link.content {
        Content::Ready(file) => file.bytes.len(),
        Content::Expected => 0,
    }
}

impl Links {
    pub fn new(base: String) -> Self {
        Links { base, kept: Mutex::default() }
    }

    /// Живые ссылки; устаревшие забываются тут же.
    fn kept(&self) -> MutexGuard<'_, BTreeMap<String, Link>> {
        let mut kept = self.kept.lock().unwrap_or_else(|e| e.into_inner());
        kept.retain(|_, link| link.made.elapsed() < LIFE);
        kept
    }

    fn add(&self, content: Content) -> Result<String, Problem> {
        let mut bytes = [0; 16];
        getrandom::fill(&mut bytes).map_err(Problem::storage)?;
        let key: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
        let mut kept = self.kept();
        kept.insert(key.clone(), Link { made: Instant::now(), content });
        shrink(&mut kept, &key);
        Ok(key)
    }

    /// Кладёт файл и возвращает ссылку на него.
    pub fn offer(&self, file: Exported) -> Result<String, Problem> {
        let name = crate::api::encoded(&file.name);
        Ok(format!("{}/files/{}/{name}", self.base, self.add(Content::Ready(Arc::new(file)))?))
    }

    /// Ключ и адрес, по которому ждём файл.
    pub fn expect(&self) -> Result<(String, String), Problem> {
        let key = self.add(Content::Expected)?;
        let url = format!("{}/uploads/{key}", self.base);
        Ok((key, url))
    }

    pub fn expects(&self, key: &str) -> bool {
        self.kept().contains_key(key)
    }

    /// Принимает файл. Прислать его по той же ссылке можно и ещё раз.
    pub fn receive(&self, key: &str, bytes: Vec<u8>) -> Result<(), Problem> {
        if bytes.is_empty() {
            return Err(Problem::bad("empty_file", "Файл пустой"));
        }
        if bytes.len() > MAX_BYTES {
            return Err(Problem::new(StatusCode::PAYLOAD_TOO_LARGE, "bad_body", "Файл слишком большой"));
        }
        let mut kept = self.kept();
        let link = kept.get_mut(key).ok_or_else(Problem::no_link)?;
        link.content = Content::Ready(Arc::new(Exported { name: "upload".into(), mime: "application/octet-stream", bytes }));
        shrink(&mut kept, key);
        Ok(())
    }

    /// Файл по ключу; None, если ключ чужой, устарел или файл ещё не прислали.
    pub fn file(&self, key: &str) -> Option<Arc<Exported>> {
        match &self.kept().get(key)?.content {
            Content::Ready(file) => Some(file.clone()),
            Content::Expected => None,
        }
    }
}

/// Забывает самые старые ссылки, если файлов стало слишком много. Только что положенную не трогает.
fn shrink(kept: &mut BTreeMap<String, Link>, fresh: &str) {
    while kept.len() > MAX_FILES || kept.values().map(size).sum::<usize>() > MAX_BYTES {
        let oldest = kept.iter().filter(|(key, _)| *key != fresh).min_by_key(|(_, link)| link.made).map(|(key, _)| key.clone());
        let Some(oldest) = oldest else { return };
        kept.remove(&oldest);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(size: usize) -> Exported {
        Exported { name: "Жаба 1.png".into(), mime: "image/png", bytes: vec![1; size] }
    }

    #[test]
    fn there_and_back() {
        let links = Links::new("https://a.dev/yopix".into());
        let url = links.offer(file(3)).unwrap();
        let key = url.strip_prefix("https://a.dev/yopix/files/").unwrap().strip_suffix("/%D0%96%D0%B0%D0%B1%D0%B0%201.png").unwrap();
        assert_eq!(links.file(key).unwrap().bytes.len(), 3);
        assert!(links.file("чужой").is_none() && !links.expects("чужой"));
        let (key, _) = links.expect().unwrap();
        assert!(links.expects(&key) && links.file(&key).is_none());
        assert!(links.receive(&key, vec![]).is_err() && links.receive("чужой", vec![1]).is_err());
        links.receive(&key, vec![7]).unwrap();
        assert_eq!(links.file(&key).unwrap().bytes, [7]);
    }

    #[test]
    fn old_files_give_way() {
        let links = Links::new(String::new());
        let key = |url: String| url.split('/').nth(2).unwrap().to_string();
        let first = key(links.offer(file(MAX_BYTES / 2)).unwrap());
        let second = key(links.offer(file(MAX_BYTES / 2 + 1)).unwrap());
        assert!(links.file(&first).is_none() && links.file(&second).is_some());
        for _ in 0..MAX_FILES + 5 {
            links.offer(file(1)).unwrap();
        }
        assert!(links.kept().len() <= MAX_FILES);
    }
}
