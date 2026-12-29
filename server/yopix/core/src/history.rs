//! Отмена и повтор. Каждое изменение хранит то, что было, и умеет меняться с документом местами:
//! первый обмен отменяет, второй возвращает.

use std::collections::VecDeque;
use std::mem;

use crate::document::{CelData, DataId, Document, Structure};
use crate::{Limits, Rect};

/// Одно изменение внутри шага истории.
#[derive(Debug)]
pub(crate) enum Change {
    Structure(Box<Structure>),
    /// Содержимое целиком. None: его не было.
    Data(DataId, Option<CelData>),
    /// Только место и непрозрачность.
    Place { id: DataId, x: i32, y: i32, opacity: u8 },
    /// Область пикселей, в координатах содержимого.
    Pixels { id: DataId, area: Rect, bytes: Vec<u8> },
}

impl Change {
    fn swap(&mut self, doc: &mut Document) {
        match self {
            Change::Structure(saved) => mem::swap(saved.as_mut(), &mut doc.structure),
            Change::Data(id, saved) => {
                let current = doc.data.remove(id);
                if let Some(data) = mem::replace(saved, current) {
                    doc.data.insert(*id, data);
                }
            }
            Change::Place { id, x, y, opacity } => {
                if let Some(data) = doc.data.get_mut(id) {
                    mem::swap(x, &mut data.x);
                    mem::swap(y, &mut data.y);
                    mem::swap(opacity, &mut data.opacity);
                }
            }
            Change::Pixels { id, area, bytes } => {
                if let Some(data) = doc.data.get_mut(id) {
                    data.pixels.swap(*area, bytes);
                }
            }
        }
    }

    /// Сколько памяти занимает, приблизительно.
    fn weight(&self) -> usize {
        mem::size_of::<Change>()
            + match self {
                Change::Structure(s) => {
                    let names: usize = s.layers.iter().map(|l| l.name.len() + mem::size_of_val(l)).sum();
                    names + s.tags.iter().map(|t| t.name.len() + mem::size_of_val(t)).sum::<usize>() + s.palette.len() * 4 + mem::size_of_val(&s.frames[..]) + s.cels.len() * 24 + s.tilesets.iter().map(|t| t.name.len() + 64 + mem::size_of_val(&t.tiles[..])).sum::<usize>() + s.slices.len() * 96
                }
                Change::Data(_, Some(data)) => data.pixels.bytes().len(),
                Change::Pixels { bytes, .. } => bytes.len(),
                Change::Data(_, None) | Change::Place { .. } => 0,
            }
    }
}

/// Шаг истории: всё, что сделал один пакет.
#[derive(Debug, Default)]
pub(crate) struct Entry {
    pub changes: Vec<Change>,
    /// Какие места холста затронуты: нужно, чтобы перерисовать только их.
    pub touched: Vec<(DataId, Rect)>,
}

impl Entry {
    /// Возвращает документ к состоянию до шага.
    pub fn revert(&mut self, doc: &mut Document) {
        self.changes.iter_mut().rev().for_each(|change| change.swap(doc));
    }

    /// Возвращает документ к состоянию после шага.
    pub fn replay(&mut self, doc: &mut Document) {
        self.changes.iter_mut().for_each(|change| change.swap(doc));
    }

    /// Менялись ли слои, кадры, палитра или расстановка Cel: тогда перерисовывают всё.
    pub fn changes_structure(&self) -> bool {
        self.changes.iter().any(|change| matches!(change, Change::Structure(_)))
    }

    fn weight(&self) -> usize {
        self.changes.iter().map(Change::weight).sum()
    }
}

/// Сделанные и отменённые шаги.
#[derive(Debug, Default)]
pub(crate) struct History {
    done: VecDeque<Entry>,
    undone: Vec<Entry>,
}

impl History {
    /// Записывает новый шаг. Отменённые шаги после этого повторить нельзя, самые старые забываются.
    pub fn push(&mut self, entry: Entry, limits: &Limits) {
        self.undone.clear();
        self.done.push_back(entry);
        let mut weight: usize = self.done.iter().map(Entry::weight).sum();
        while self.done.len() > 1 && (weight > limits.history_bytes || self.done.len() > limits.history_steps) {
            weight -= self.done.pop_front().map_or(0, |oldest| oldest.weight());
        }
    }

    /// Отменяет последний шаг и отдаёт его.
    pub fn undo(&mut self, doc: &mut Document) -> Option<&Entry> {
        let mut entry = self.done.pop_back()?;
        entry.revert(doc);
        self.undone.push(entry);
        self.undone.last()
    }

    /// Повторяет последний отменённый шаг и отдаёт его.
    pub fn redo(&mut self, doc: &mut Document) -> Option<&Entry> {
        let mut entry = self.undone.pop()?;
        entry.replay(doc);
        self.done.push_back(entry);
        self.done.back()
    }

    /// Сколько шагов можно отменить и сколько повторить.
    pub fn steps(&self) -> (usize, usize) {
        (self.done.len(), self.undone.len())
    }
}
