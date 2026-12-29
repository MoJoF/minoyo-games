//! ZIP ровно в том объёме, который нужен YoPix: обычные записи, без шифрования, без ZIP64 и без частей.
//!
//! Готовый крейт `zip` не подошёл: в браузерной сборке он требует wasm-bindgen и источник случайных чисел.
//! Верность формата проверяют тесты, где тот же `zip` читает наши архивы, а мы читаем его.

use std::collections::BTreeMap;
use std::io::{Read, Write};

use flate2::read::DeflateDecoder;
use flate2::write::DeflateEncoder;
use flate2::{Compression, Crc};

use crate::FileError;

const LOCAL: u32 = 0x0403_4b50;
const CENTRAL: u32 = 0x0201_4b50;
const END: u32 = 0x0605_4b50;
const END_SIZE: usize = 22;
/// Имена записаны в UTF-8.
const UTF8: u16 = 1 << 11;
const ENCRYPTED: u16 = 1;
const STORED: u16 = 0;
const DEFLATED: u16 = 8;
/// 1 января 1980: время записей всегда одно, чтобы файл зависел только от содержимого.
const DATE: u16 = 0x0021;

fn crc(bytes: &[u8]) -> u32 {
    let mut crc = Crc::new();
    crc.update(bytes);
    crc.sum()
}

/// Архив, который собирается в памяти.
#[derive(Default)]
pub struct Writer {
    out: Vec<u8>,
    central: Vec<u8>,
    count: u16,
}

impl Writer {
    /// Добавляет запись со сжатием.
    pub fn add(&mut self, name: &str, bytes: &[u8]) -> Result<(), FileError> {
        // Автосохранение сжимает документ на каждой паузе, поэтому быстрое сжатие важнее нескольких процентов размера.
        let mut encoder = DeflateEncoder::new(Vec::new(), Compression::new(3));
        encoder.write_all(bytes).map_err(FileError::broken)?;
        self.write(name, bytes, DEFLATED, &encoder.finish().map_err(FileError::broken)?)
    }

    /// Добавляет то, что уже сжато внутри себя.
    pub fn add_packed(&mut self, name: &str, bytes: &[u8]) -> Result<(), FileError> {
        self.write(name, bytes, STORED, bytes)
    }

    fn write(&mut self, name: &str, bytes: &[u8], method: u16, packed: &[u8]) -> Result<(), FileError> {
        let size = |length: usize| u32::try_from(length).ok().filter(|&size| size < u32::MAX).ok_or_else(|| FileError::broken("архив больше четырёх гигабайт"));
        let name_length = u16::try_from(name.len()).map_err(FileError::broken)?;
        let offset = size(self.out.len())?;
        // Общая часть обоих заголовков: версия, флаги, сжатие, время, дата, контрольная сумма, размеры, длина имени.
        let mut common = Vec::new();
        for short in [20, UTF8, method, 0, DATE] {
            common.extend(short.to_le_bytes());
        }
        for long in [crc(bytes), size(packed.len())?, size(bytes.len())?] {
            common.extend(long.to_le_bytes());
        }
        common.extend(name_length.to_le_bytes());
        common.extend([0, 0]);

        self.out.extend(LOCAL.to_le_bytes());
        self.out.extend(&common);
        self.out.extend(name.as_bytes());
        self.out.extend(packed);

        self.central.extend(CENTRAL.to_le_bytes());
        self.central.extend(20u16.to_le_bytes());
        self.central.extend(&common);
        self.central.extend([0; 10]);
        self.central.extend(offset.to_le_bytes());
        self.central.extend(name.as_bytes());
        self.count = self.count.checked_add(1).ok_or_else(|| FileError::broken("слишком много записей"))?;
        Ok(())
    }

    pub fn finish(mut self) -> Result<Vec<u8>, FileError> {
        let offset = u32::try_from(self.out.len()).map_err(FileError::broken)?;
        let size = u32::try_from(self.central.len()).map_err(FileError::broken)?;
        self.out.append(&mut self.central);
        self.out.extend(END.to_le_bytes());
        self.out.extend([0; 4]);
        self.out.extend(self.count.to_le_bytes());
        self.out.extend(self.count.to_le_bytes());
        self.out.extend(size.to_le_bytes());
        self.out.extend(offset.to_le_bytes());
        self.out.extend([0; 2]);
        Ok(self.out)
    }
}

/// Запись в оглавлении.
struct Entry {
    method: u16,
    crc: u32,
    packed: usize,
    size: u64,
    offset: usize,
}

/// Чужой архив. Ни одному числу в нём не верит: всё читается с проверкой границ.
pub struct Reader<'a> {
    bytes: &'a [u8],
    entries: BTreeMap<&'a [u8], Entry>,
}

fn short(bytes: &[u8], at: usize) -> Result<u16, FileError> {
    let found = bytes.get(at..).and_then(|rest| rest.first_chunk());
    found.map(|chunk| u16::from_le_bytes(*chunk)).ok_or_else(|| FileError::broken("архив обрывается"))
}

fn long(bytes: &[u8], at: usize) -> Result<u32, FileError> {
    Ok(u32::from(short(bytes, at)?) | u32::from(short(bytes, at.saturating_add(2))?) << 16)
}

impl<'a> Reader<'a> {
    /// Читает оглавление.
    pub fn new(bytes: &'a [u8]) -> Result<Self, FileError> {
        // Конец оглавления ищем с хвоста: после него может стоять комментарий до 64 КБ.
        let last = bytes.len().checked_sub(END_SIZE).ok_or_else(|| FileError::broken("архив слишком короткий"))?;
        let first = last.saturating_sub(usize::from(u16::MAX));
        let end = (first..=last).rev().find(|&at| bytes[at..].starts_with(&END.to_le_bytes())).ok_or_else(|| FileError::broken("у архива нет оглавления"))?;
        let mut at = long(bytes, end + 16)? as usize;
        let mut entries = BTreeMap::new();
        for _ in 0..short(bytes, end + 10)? {
            if long(bytes, at)? != CENTRAL || short(bytes, at + 8)? & ENCRYPTED != 0 {
                return Err(FileError::broken("оглавление архива испорчено"));
            }
            let entry = Entry {
                method: short(bytes, at + 10)?,
                crc: long(bytes, at + 16)?,
                packed: long(bytes, at + 20)? as usize,
                size: u64::from(long(bytes, at + 24)?),
                offset: long(bytes, at + 42)? as usize,
            };
            let name_end = at + 46 + usize::from(short(bytes, at + 28)?);
            let name = bytes.get(at + 46..name_end).ok_or_else(|| FileError::broken("архив обрывается"))?;
            if entries.insert(name, entry).is_some() {
                return Err(FileError::broken("в архиве две записи с одним именем"));
            }
            at = name_end + usize::from(short(bytes, at + 30)?) + usize::from(short(bytes, at + 32)?);
        }
        Ok(Reader { bytes, entries })
    }

    /// Содержимое записи. Больше `max` байт не распаковывает, что бы ни обещало оглавление.
    pub fn read(&self, name: &str, max: u64) -> Result<Vec<u8>, FileError> {
        let broken = |why: &str| FileError::broken(format!("{name}: {why}"));
        let entry = self.entries.get(name.as_bytes()).ok_or_else(|| broken("нет в архиве"))?;
        if entry.size > max {
            return Err(broken("больше, чем должно быть"));
        }
        if long(self.bytes, entry.offset)? != LOCAL {
            return Err(broken("не на своём месте"));
        }
        let start = entry.offset + 30 + usize::from(short(self.bytes, entry.offset + 26)?) + usize::from(short(self.bytes, entry.offset + 28)?);
        let packed = start.checked_add(entry.packed).and_then(|end| self.bytes.get(start..end)).ok_or_else(|| broken("обрывается"))?;
        let mut out = Vec::new();
        // Лишний байт выдаёт запись длиннее обещанного.
        match entry.method {
            STORED => packed.take(entry.size + 1).read_to_end(&mut out),
            DEFLATED => DeflateDecoder::new(packed).take(entry.size + 1).read_to_end(&mut out),
            _ => return Err(broken("неизвестное сжатие")),
        }
        .map_err(|error| broken(&error.to_string()))?;
        if out.len() as u64 != entry.size || crc(&out) != entry.crc { Err(broken("не сходится контрольная сумма")) } else { Ok(out) }
    }
}
