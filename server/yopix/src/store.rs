//! Рисунки на диске: по файлу `.yopix` на каждый.
//!
//! ```text
//! projects/<номер>.yopix         нынешний файл
//! recovery/<номер>/<время>.yopix прежние версии: не чаще раза в десять минут, не больше пяти
//! trash/<номер>.yopix            удалённые, хранятся 30 дней
//! ```
//!
//! Имена файлов составляет только сервер. Запись идёт во временный файл, потом он подменяет старый:
//! при отключении света останется либо прежний рисунок, либо новый, но не половина.

use std::fmt;
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;

const KEEP_VERSIONS: usize = 5;
const BETWEEN_VERSIONS: Duration = Duration::from_secs(600);
const KEEP_DELETED: Duration = Duration::from_secs(30 * 24 * 3600);

/// Номер рисунка: шестнадцать шестнадцатеричных знаков. Другого значения не бывает, поэтому в путь его можно подставлять.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct ProjectId(u64);

impl ProjectId {
    pub fn random() -> io::Result<Self> {
        let mut bytes = [0; 8];
        getrandom::fill(&mut bytes).map_err(|error| io::Error::other(error.to_string()))?;
        Ok(ProjectId(u64::from_be_bytes(bytes)))
    }

    pub fn parse(text: &str) -> Option<Self> {
        let right = text.len() == 16 && text.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
        right.then(|| u64::from_str_radix(text, 16).ok().map(ProjectId)).flatten()
    }
}

impl fmt::Display for ProjectId {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{:016x}", self.0)
    }
}

impl fmt::Debug for ProjectId {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        fmt::Display::fmt(self, f)
    }
}

impl Serialize for ProjectId {
    fn serialize<S: serde::Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        to.collect_str(self)
    }
}

pub struct Store {
    dir: PathBuf,
}

/// Миллисекунды с 1970 года.
pub fn millis(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

fn age(path: &Path) -> io::Result<Duration> {
    Ok(SystemTime::now().duration_since(fs::metadata(path)?.modified()?).unwrap_or_default())
}

impl Store {
    /// Готовит папки и убирает давно удалённое и недописанное.
    pub fn open(dir: &Path) -> io::Result<Self> {
        for part in ["projects", "recovery", "trash"] {
            fs::create_dir_all(dir.join(part))?;
        }
        let store = Store { dir: dir.to_path_buf() };
        for path in files(&dir.join("projects"))?.into_iter().filter(|path| path.extension().is_some_and(|e| e == "tmp")) {
            fs::remove_file(path)?;
        }
        for path in files(&dir.join("trash"))? {
            if age(&path)? > KEEP_DELETED {
                fs::remove_file(path)?;
            }
        }
        Ok(store)
    }

    fn path(&self, id: ProjectId) -> PathBuf {
        self.dir.join("projects").join(format!("{id}.yopix"))
    }

    fn versions_dir(&self, id: ProjectId) -> PathBuf {
        self.dir.join("recovery").join(id.to_string())
    }

    /// Номера всех рисунков и когда их меняли.
    pub fn list(&self) -> io::Result<Vec<(ProjectId, u64)>> {
        let mut found = Vec::new();
        for path in files(&self.dir.join("projects"))? {
            let id = path.file_name().and_then(|name| name.to_str()).and_then(|name| name.strip_suffix(".yopix")).and_then(ProjectId::parse);
            if let Some(id) = id {
                found.push((id, millis(fs::metadata(&path)?.modified()?)));
            }
        }
        Ok(found)
    }

    pub fn read(&self, id: ProjectId) -> io::Result<Vec<u8>> {
        fs::read(self.path(id))
    }

    /// Прежние версии, новые первыми.
    pub fn versions(&self, id: ProjectId) -> io::Result<Vec<PathBuf>> {
        let dir = self.versions_dir(id);
        let mut found = if dir.exists() { files(&dir)? } else { Vec::new() };
        found.sort();
        found.reverse();
        Ok(found)
    }

    /// Записывает рисунок целиком или не меняет ничего.
    pub fn write(&self, id: ProjectId, bytes: &[u8]) -> io::Result<()> {
        let path = self.path(id);
        let temporary = path.with_extension("tmp");
        let written = File::create(&temporary).and_then(|mut file| {
            file.write_all(bytes)?;
            file.sync_all()
        });
        if let Err(error) = written.and_then(|()| self.keep_version(id)).and_then(|()| fs::rename(&temporary, &path)) {
            // Место могло кончиться из-за этого самого файла.
            if temporary.exists() {
                fs::remove_file(&temporary)?;
            }
            return Err(error);
        }
        File::open(self.dir.join("projects"))?.sync_all()
    }

    /// Откладывает нынешний файл в прежние версии, если последняя отложена давно.
    fn keep_version(&self, id: ProjectId) -> io::Result<()> {
        let path = self.path(id);
        if !path.exists() {
            return Ok(());
        }
        let versions = self.versions(id)?;
        if let Some(last) = versions.first() {
            if age(last)? < BETWEEN_VERSIONS {
                return Ok(());
            }
        }
        let dir = self.versions_dir(id);
        fs::create_dir_all(&dir)?;
        let name = format!("{:015}.yopix", millis(SystemTime::now()));
        fs::copy(&path, dir.join(name))?;
        versions.iter().skip(KEEP_VERSIONS - 1).try_for_each(fs::remove_file)
    }

    /// Убирает в корзину. Через 30 дней она очистится сама.
    pub fn delete(&self, id: ProjectId) -> io::Result<()> {
        let target = self.dir.join("trash").join(format!("{id}.yopix"));
        fs::rename(self.path(id), &target)?;
        File::options().append(true).open(&target)?.set_modified(SystemTime::now())?;
        let versions = self.versions_dir(id);
        if versions.exists() { fs::remove_dir_all(versions) } else { Ok(()) }
    }
}

fn files(dir: &Path) -> io::Result<Vec<PathBuf>> {
    fs::read_dir(dir)?.map(|entry| entry.map(|e| e.path())).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store(name: &str) -> (Store, PathBuf) {
        let dir = std::env::temp_dir().join(format!("yopix-store-{name}-{}", std::process::id()));
        if dir.exists() {
            fs::remove_dir_all(&dir).unwrap();
        }
        (Store::open(&dir).unwrap(), dir)
    }

    #[test]
    fn only_our_names_become_paths() {
        let id = ProjectId::random().unwrap();
        assert_eq!(ProjectId::parse(&id.to_string()), Some(id));
        for bad in ["", "../../etc/passwd", "0123456789ABCDEF", "0123456789abcde", "+123456789abcdef", "0123456789abcdef0", "0123456789abcde/"] {
            assert_eq!(ProjectId::parse(bad), None, "{bad}");
        }
    }

    #[test]
    fn write_read_delete() {
        let (store, dir) = store("basic");
        let id = ProjectId::random().unwrap();
        store.write(id, b"1").unwrap();
        store.write(id, b"2").unwrap();
        store.write(id, b"3").unwrap();
        assert_eq!(store.read(id).unwrap(), b"3");
        assert_eq!(store.versions(id).unwrap().len(), 1, "не чаще раза в десять минут");
        assert_eq!(fs::read(&store.versions(id).unwrap()[0]).unwrap(), b"1");
        assert_eq!(store.list().unwrap().len(), 1);
        fs::write(dir.join("projects/0000000000000001.tmp"), b"half").unwrap();
        fs::write(dir.join("projects/чужой.txt"), b"?").unwrap();
        store.delete(id).unwrap();
        let store = Store::open(&dir).unwrap();
        assert!(store.list().unwrap().is_empty() && store.read(id).is_err());
        assert!(!dir.join("projects/0000000000000001.tmp").exists() && dir.join("projects/чужой.txt").exists());
        assert!(dir.join(format!("trash/{id}.yopix")).exists());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn versions_are_few() {
        let (store, dir) = store("versions");
        let id = ProjectId::random().unwrap();
        for n in 0..9u8 {
            store.write(id, &[n]).unwrap();
            for path in store.versions(id).unwrap() {
                let old = SystemTime::now() - BETWEEN_VERSIONS * 2;
                File::options().append(true).open(path).unwrap().set_modified(old).unwrap();
            }
            std::thread::sleep(Duration::from_millis(2));
        }
        let kept: Vec<_> = store.versions(id).unwrap().iter().map(|path| fs::read(path).unwrap()[0]).collect();
        assert_eq!(kept, [7, 6, 5, 4, 3]);
        fs::remove_dir_all(dir).unwrap();
    }
}
