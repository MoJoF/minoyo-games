//! Снимки магазинов на диске.
//!
//! `shops/<хеш токена Host>/` — папка магазина: `snapshot-1.json` … `snapshot-3.json` (1 — новейший, формат записи —
//! как у сохранения в браузере) и `room.json` — код, настройки, прежние игроки, чат, `open` (поднять комнату после
//! перезапуска) и `closedAt`. `diagnostics/` — состояние комнат, упавших с ошибкой.
//!
//! Пишет отдельный поток, по очереди: диск не задерживает симуляцию. Запись — во временный файл и переименованием:
//! обрыв посреди записи прежний снимок не портит. Повреждённый снимок при чтении пропускается.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread::JoinHandle;
use std::time::{Duration, SystemTime};

use serde::Deserialize;
use serde_json::value::RawValue;
use tracing::{info, warn};

use crate::json::{self, J};
use crate::obj;
use crate::wire::is_sha256_hex;

/// Сколько последних снимков магазина хранится.
const SNAPSHOT_KEEP: usize = 3;
/// Сколько дней после закрытия комнаты.
const KEEP_DAYS: u64 = 7;

/// Контрольная сумма записи: FNV-1a, 32 бита, по единицам UTF-16 — как в браузере.
fn checksum(text: &str) -> String {
    let hash = text.encode_utf16().fold(0x811c_9dc5_u32, |h, unit| (h ^ u32::from(unit)).wrapping_mul(0x0100_0193));
    format!("{hash:08x}")
}

/// Запись снимка из данных магазина (Game::serialize).
pub fn make_record(data: &J, saved_at: f64) -> String {
    let text = data.to_string();
    let field = |path: [&str; 2]| data.get(path[0]).and_then(|v| v.get(path[1])).cloned().unwrap_or(J::Null);
    let head = obj! {
        "format" => "supermarket-paradise-save",
        "savedAt" => saved_at,
        "day" => field(["day", "day"]),
        "balanceCents" => field(["ledger", "balanceCents"]),
        "checksum" => checksum(&text),
    };
    let mut record = head.to_string();
    record.pop();
    record + ",\"data\":" + &text + "}"
}

/// Целый снимок: данные магазина и когда он записан, мс с 1970.
pub struct Snapshot {
    pub data: J,
    pub saved_at: f64,
}

pub fn parse_record(text: &str) -> Result<Snapshot, String> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Record<'a> {
        saved_at: f64,
        checksum: String,
        #[serde(borrow)]
        data: &'a RawValue,
    }
    let record: Record = serde_json::from_str(text).map_err(|e| format!("запись повреждена: {e}"))?;
    if checksum(record.data.get()) != record.checksum {
        return Err("контрольная сумма не совпадает".into());
    }
    let data = json::parse(record.data.get()).map_err(|e| format!("данные повреждены: {e}"))?;
    Ok(Snapshot { data, saved_at: record.saved_at })
}

enum Job {
    Save { hash: String, record: Option<String>, meta: Option<String> },
    Diagnostic { name: String, text: String },
    Cleanup,
    /// Все прежние записи закончены.
    Flush(Sender<()>),
}

pub struct Store {
    files: Files,
    jobs: Option<Sender<Job>>,
    writer: Option<JoinHandle<()>>,
}

impl Store {
    pub fn open(dir: &Path) -> io::Result<Store> {
        let files = Files { shops: dir.join("shops"), diagnostics: dir.join("diagnostics") };
        fs::create_dir_all(&files.shops)?;
        let (jobs, queue) = mpsc::channel();
        let own = files.clone();
        let writer = std::thread::Builder::new().name("snapshots".into()).spawn(move || own.write_all(&queue))?;
        Ok(Store { files, jobs: Some(jobs), writer: Some(writer) })
    }

    fn push(&self, job: Job) {
        if let Some(jobs) = &self.jobs {
            let _ = jobs.send(job);
        }
    }

    /// Снимок и комната магазина: снимки сдвигаются 1 → 2 → 3, самый старый удаляется.
    pub fn save(&self, hash: &str, record: Option<String>, meta: &J) {
        self.push(Job::Save { hash: hash.to_owned(), record, meta: Some(meta.to_string()) });
    }

    pub fn write_diagnostic(&self, code: &str, at: f64, info: &J) {
        self.push(Job::Diagnostic { name: format!("{at}-{code}.json"), text: info.to_string() });
    }

    pub fn cleanup(&self) {
        self.push(Job::Cleanup);
    }

    pub fn flush(&self) {
        let (done, wait) = mpsc::channel();
        self.push(Job::Flush(done));
        let _ = wait.recv();
    }

    /// Новейший целый снимок; `is_valid` — полная проверка данных симуляцией.
    pub fn read_snapshot(&self, hash: &str, is_valid: impl Fn(&J) -> Result<(), String>) -> Option<Snapshot> {
        self.flush();
        (1..=SNAPSHOT_KEEP).find_map(|index| {
            let text = fs::read_to_string(self.files.snapshot(hash, index)).ok()?;
            let snapshot = parse_record(&text).and_then(|s| is_valid(&s.data).map(|()| s));
            snapshot.inspect_err(|error| warn!("Снимок {}/{index} не загрузился: {error}", short(hash))).ok()
        })
    }

    pub fn read_meta(&self, hash: &str) -> Option<J> {
        self.flush();
        self.files.read_meta(hash)
    }

    /// Магазины, чьи комнаты были открыты при остановке или падении сервера.
    pub fn open_shops(&self) -> Vec<(String, J)> {
        let metas = self.files.shops().into_iter().filter_map(|hash| Some((self.files.read_meta(&hash)?, hash)));
        metas.filter(|(meta, _)| is_open(meta)).map(|(meta, hash)| (hash, meta)).collect()
    }
}

impl Drop for Store {
    /// Начатые записи дописываются.
    fn drop(&mut self) {
        self.jobs = None;
        if let Some(writer) = self.writer.take() {
            let _ = writer.join();
        }
    }
}

fn short(hash: &str) -> &str {
    &hash[..8]
}

fn is_open(meta: &J) -> bool {
    meta.get("open").and_then(J::bool) == Some(true)
}

#[derive(Clone)]
struct Files {
    shops: PathBuf,
    diagnostics: PathBuf,
}

impl Files {
    fn snapshot(&self, hash: &str, index: usize) -> PathBuf {
        self.shops.join(hash).join(format!("snapshot-{index}.json"))
    }

    fn shops(&self) -> Vec<String> {
        let entries = fs::read_dir(&self.shops).into_iter().flatten().flatten();
        entries.filter_map(|e| e.file_name().into_string().ok()).filter(|name| is_sha256_hex(name)).collect()
    }

    fn read_meta(&self, hash: &str) -> Option<J> {
        let text = fs::read_to_string(self.shops.join(hash).join("room.json")).ok()?;
        let meta = json::parse(&text).inspect_err(|error| warn!("Комната магазина {} повреждена: {error}", short(hash)));
        meta.ok().filter(J::is_obj)
    }

    fn write_all(&self, queue: &Receiver<Job>) {
        for job in queue {
            match job {
                Job::Save { hash, record, meta } => {
                    if let Err(error) = self.save(&hash, record, meta) {
                        warn!("Снимок магазина {} не записан: {error}", short(&hash));
                    }
                }
                Job::Diagnostic { name, text } => {
                    let file = self.diagnostics.join(name);
                    match fs::create_dir_all(&self.diagnostics).and_then(|()| fs::write(&file, text)) {
                        Ok(()) => info!("Диагностика: {}", file.display()),
                        Err(error) => warn!("Диагностика не записана: {error}"),
                    }
                }
                Job::Cleanup => match self.cleanup() {
                    0 => {}
                    removed => info!("Удалены старые снимки: {removed}"),
                },
                Job::Flush(done) => {
                    let _ = done.send(());
                }
            }
        }
    }

    fn save(&self, hash: &str, record: Option<String>, meta: Option<String>) -> io::Result<()> {
        let dir = self.shops.join(hash);
        fs::create_dir_all(&dir)?;
        let write = |name: &str, text: String| {
            let path = dir.join(name);
            fs::write(&path, text).map(|()| path)
        };
        if let Some(record) = record {
            let written = write("snapshot.tmp", record)?;
            for index in (1..SNAPSHOT_KEEP).rev() {
                match fs::rename(self.snapshot(hash, index), self.snapshot(hash, index + 1)) {
                    Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
                    _ => {}
                }
            }
            fs::rename(written, self.snapshot(hash, 1))?;
        }
        if let Some(meta) = meta {
            fs::rename(write("room.tmp", meta)?, dir.join("room.json"))?;
        }
        Ok(())
    }

    /// Удаляет магазины, закрытые давно, и старую диагностику. Возвращает число магазинов.
    fn cleanup(&self) -> usize {
        let limit = SystemTime::now() - Duration::from_secs(KEEP_DAYS * 24 * 3600);
        let is_old = |path: &Path| fs::metadata(path).and_then(|m| m.modified()).is_ok_and(|at| at < limit);
        let mut removed = 0;
        for hash in self.shops() {
            let dir = self.shops.join(&hash);
            let meta = self.read_meta(&hash);
            if meta.as_ref().is_some_and(is_open) {
                continue;
            }
            // Нет времени закрытия — по времени изменения папки.
            let closed_at = meta.as_ref().and_then(|m| m.get("closedAt")).and_then(J::num);
            let is_expired = match closed_at {
                Some(at) => at < limit.duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_millis() as f64,
                None => is_old(&dir),
            };
            if is_expired && fs::remove_dir_all(&dir).is_ok() {
                removed += 1;
            }
        }
        for entry in fs::read_dir(&self.diagnostics).into_iter().flatten().flatten() {
            if is_old(&entry.path()) {
                let _ = fs::remove_file(entry.path());
            }
        }
        removed
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Своя папка на проверку; прежняя с тем же именем удаляется.
    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("supermarket-store-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    fn data(day: i64) -> J {
        obj! { "version" => 1, "day" => obj! { "day" => day }, "ledger" => obj! { "balanceCents" => 5 }, "имя" => "🙂" }
    }

    #[test]
    fn record_is_the_same_as_in_browser() {
        // Записано makeRecord из save-store.js.
        let text = r#"{"format":"supermarket-paradise-save","savedAt":5,"day":2,"balanceCents":5,"checksum":"b2141879","data":{"version":1,"day":{"day":2},"ledger":{"balanceCents":5},"имя":"🙂"}}"#;
        assert_eq!(make_record(&data(2), 5.0), text);
        assert_eq!(parse_record(text).unwrap().data, data(2));
        assert!(parse_record(&text.replace("\"day\":{\"day\":2}", "\"day\":{\"day\":3}")).is_err());
        assert!(parse_record(&text[..60]).is_err());
    }

    #[test]
    fn keeps_last_snapshots_and_skips_broken() {
        let dir = folder("rotate");
        let store = Store::open(&dir).unwrap();
        let hash = "a".repeat(64);
        for day in 1..=5 {
            store.save(&hash, Some(make_record(&data(day), day as f64)), &obj! { "open" => day == 5 });
        }
        let read = || store.read_snapshot(&hash, |_| Ok(())).map(|s| s.saved_at);
        assert_eq!(read(), Some(5.0));
        fs::write(store.files.snapshot(&hash, 1), "{\"обрыв").unwrap();
        assert_eq!(read(), Some(4.0));
        let checked = store.read_snapshot(&hash, |data| if *data == data_of_day(3) { Ok(()) } else { Err("не то".into()) });
        assert_eq!(checked.map(|s| s.saved_at), Some(3.0));
        assert!(!store.files.snapshot(&hash, 4).exists());
        assert_eq!(store.open_shops().len(), 1);
        drop(store);
        fs::remove_dir_all(dir).unwrap();
    }

    fn data_of_day(day: i64) -> J {
        data(day)
    }

    #[test]
    fn cleanup_removes_only_long_closed() {
        let dir = folder("cleanup");
        let store = Store::open(&dir).unwrap();
        let shop = |letter: &str, meta: J| store.save(&letter.repeat(64), None, &meta);
        let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap().as_millis() as f64;
        shop("a", obj! { "open" => false, "closedAt" => 1000 });
        shop("b", obj! { "open" => true, "closedAt" => J::Null });
        shop("c", obj! { "open" => false, "closedAt" => now });
        store.cleanup();
        store.flush();
        let mut left = store.files.shops();
        left.sort();
        assert_eq!(left, ["b".repeat(64), "c".repeat(64)]);
        drop(store);
        fs::remove_dir_all(dir).unwrap();
    }
}
