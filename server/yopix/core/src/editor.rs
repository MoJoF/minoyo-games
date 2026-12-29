//! Редактор документа: выполняет пакеты, следит за версией, отменяет и повторяет.

use std::collections::BTreeMap;

use serde::Serialize;

use crate::compose::compose;
use crate::document::{Document, FrameId};
use crate::execute::execute;
use crate::history::{Entry, History};
use crate::transaction::Transaction;
use crate::{Command, Error, Failure, Limits, Rect};

/// Документ вместе с историей. Ожидаемая версия обязательна везде: устаревшая команда не должна испортить чужую правку.
pub struct Editor {
    doc: Document,
    history: History,
    limits: Limits,
}

/// Что создала команда пакета.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Created {
    /// Номер команды в пакете, с нуля.
    pub command: usize,
    /// Номер нового слоя или кадра.
    pub id: u32,
}

/// Изменённая часть холста в одном кадре.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Area {
    pub frame: FrameId,
    pub rect: Rect,
}

/// Итог пакета, отмены или повтора.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Outcome {
    /// Версия документа после. Не меняется, если пакет ничего не изменил.
    pub revision: u64,
    pub created: Vec<Created>,
    /// Менялись слои, кадры, палитра или расстановка Cel: перерисовать надо всё, а не только `areas`.
    pub structure: bool,
    /// Где изменились пиксели, не больше одной области на кадр.
    pub areas: Vec<Area>,
}

impl Editor {
    pub fn new(doc: Document, limits: Limits) -> Self {
        Editor { doc, history: History::default(), limits }
    }

    pub fn document(&self) -> &Document {
        &self.doc
    }

    /// Отдаёт документ, забывая историю.
    pub fn into_document(self) -> Document {
        self.doc
    }

    /// Сколько шагов можно отменить и сколько повторить.
    pub fn steps(&self) -> (usize, usize) {
        self.history.steps()
    }

    /// Выполняет пакет: либо все команды, либо ни одной. В истории это один шаг.
    pub fn apply(&mut self, expected: u64, commands: &[Command]) -> Result<Outcome, Failure> {
        let (tx, created) = self.run(expected, commands)?;
        let Some(entry) = tx.finish() else {
            return Ok(self.outcome(created, &Entry::default()));
        };
        self.doc.revision += 1;
        debug_assert_eq!(self.doc.check(), Ok(()));
        let outcome = self.outcome(created, &entry);
        self.history.push(entry, &self.limits);
        Ok(outcome)
    }

    /// Проверяет, выполнится ли пакет. Документ, версия и история не меняются.
    pub fn dry_run(&mut self, expected: u64, commands: &[Command]) -> Result<(), Failure> {
        let (tx, _) = self.run(expected, commands)?;
        tx.roll_back();
        Ok(())
    }

    /// Показывает, как выглядел бы кадр после пакета, и ничего не меняет. Так редактор рисует мазок, пока он не закончен.
    ///
    /// Собирает область `region`, а без неё ту часть кадра, где пакет изменил пиксели; None, если таких нет.
    pub fn preview(&mut self, commands: &[Command], frame: FrameId, region: Option<Rect>) -> Result<Option<(Rect, Vec<u8>)>, Failure> {
        let (tx, _) = self.run(self.doc.revision, commands)?;
        let changed = || outcome(tx.doc(), Vec::new(), tx.entry()).areas.iter().find(|area| area.frame == frame).map(|area| area.rect);
        let picture = region.or_else(changed).map(|rect| compose(tx.doc(), frame, rect).map(|pixels| (rect, pixels)));
        tx.roll_back();
        Ok(picture.transpose()?)
    }

    /// Отменяет последний шаг. Версия при этом растёт: для других клиентов это такое же изменение.
    pub fn undo(&mut self, expected: u64) -> Result<Outcome, Error> {
        self.expect(expected)?;
        let entry = self.history.undo(&mut self.doc).ok_or(Error::NothingToUndo)?;
        self.doc.revision += 1;
        Ok(outcome(&self.doc, Vec::new(), entry))
    }

    /// Повторяет последний отменённый шаг.
    pub fn redo(&mut self, expected: u64) -> Result<Outcome, Error> {
        self.expect(expected)?;
        let entry = self.history.redo(&mut self.doc).ok_or(Error::NothingToRedo)?;
        self.doc.revision += 1;
        Ok(outcome(&self.doc, Vec::new(), entry))
    }

    fn expect(&self, expected: u64) -> Result<(), Error> {
        let actual = self.doc.revision;
        if expected == actual { Ok(()) } else { Err(Error::Conflict { expected, actual }) }
    }

    /// Выполняет команды по порядку. При ошибке сам возвращает документ к началу.
    fn run(&mut self, expected: u64, commands: &[Command]) -> Result<(Transaction<'_>, Vec<Created>), Failure> {
        self.expect(expected)?;
        if commands.len() > self.limits.commands {
            return Err(Error::Limit { what: "команды в пакете", max: self.limits.commands as u64 }.into());
        }
        let mut tx = Transaction::new(&mut self.doc, &self.limits);
        let mut created = Vec::new();
        for (index, command) in commands.iter().enumerate() {
            match execute(&mut tx, command) {
                Ok(id) => created.extend(id.map(|id| Created { command: index, id })),
                Err(error) => {
                    tx.roll_back();
                    return Err(Failure { command: Some(index), error });
                }
            }
        }
        Ok((tx, created))
    }

    fn outcome(&self, created: Vec<Created>, entry: &Entry) -> Outcome {
        outcome(&self.doc, created, entry)
    }
}

/// Переводит затронутое содержимое в области кадров, где оно показано.
fn outcome(doc: &Document, created: Vec<Created>, entry: &Entry) -> Outcome {
    let mut areas: BTreeMap<FrameId, Rect> = BTreeMap::new();
    for (id, rect) in &entry.touched {
        let Some(rect) = rect.intersect(&doc.canvas()) else { continue };
        for ((_, frame), _) in doc.structure.cels.iter().filter(|(_, data)| *data == id) {
            areas.entry(*frame).and_modify(|area| *area = area.union(&rect)).or_insert(rect);
        }
    }
    Outcome {
        revision: doc.revision,
        created,
        structure: entry.changes_structure(),
        areas: areas.into_iter().map(|(frame, rect)| Area { frame, rect }).collect(),
    }
}
