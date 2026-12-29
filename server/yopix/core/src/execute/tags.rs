//! Теги анимации. Они держатся за кадры, поэтому при перестановке и удалении кадров едут за ними.

use super::{check_name, frame_at, shift};
use crate::command::Ref;
use crate::document::{Direction, FrameId, Tag, TagId};
use crate::transaction::Transaction;
use crate::Error;

pub fn create(tx: &mut Transaction, name: &str, from: &Ref, to: &Ref, direction: Direction, repeat: u16) -> Result<u32, Error> {
    let name = check_name(name)?;
    let (from, to) = range(tx, from, to)?;
    if tx.doc().tags().len() >= tx.limits.tags {
        return Err(Error::Limit { what: "теги", max: tx.limits.tags as u64 });
    }
    let id = TagId(tx.next_id()?);
    tx.structure().tags.push(Tag { id, name, from, to, direction, repeat });
    Ok(id.0)
}

pub fn set(tx: &mut Transaction, tag: u32, name: Option<&str>, from: Option<&Ref>, to: Option<&Ref>, direction: Option<Direction>, repeat: Option<u16>) -> Result<(), Error> {
    let at = tag_at(tx, tag)?;
    let old = tx.doc().tags()[at].clone();
    let name = name.map(check_name).transpose()?.unwrap_or(old.name);
    let (from, to) = range(tx, from.unwrap_or(&Ref::Id(old.from.0)), to.unwrap_or(&Ref::Id(old.to.0)))?;
    tx.structure().tags[at] = Tag { id: old.id, name, from, to, direction: direction.unwrap_or(old.direction), repeat: repeat.unwrap_or(old.repeat) };
    Ok(())
}

pub fn tag_at(tx: &Transaction, tag: u32) -> Result<usize, Error> {
    tx.doc().tags().iter().position(|t| t.id.0 == tag).ok_or(Error::UnknownTag(tag))
}

fn range(tx: &Transaction, from: &Ref, to: &Ref) -> Result<(FrameId, FrameId), Error> {
    let (first, last) = (frame_at(tx, from)?, frame_at(tx, to)?);
    let frames = tx.doc().frames();
    if first > last { Err(Error::BadRange) } else { Ok((frames[first].id, frames[last].id)) }
}

/// Переставляет кадр. Перестановка внутри тега оставляет его на прежних местах; кадр, унесённый наружу, из тега выпадает.
pub fn follow_move(tx: &mut Transaction, at: usize, index: usize) -> Result<(), Error> {
    if index >= tx.doc().frames().len() {
        return shift(&mut tx.structure().frames, at, index);
    }
    let structure = tx.structure();
    let spans: Vec<(usize, usize)> = structure.tags.iter().map(|tag| structure.span(tag)).collect();
    for (tag, &(from, to)) in structure.tags.iter_mut().zip(&spans) {
        if (from..=to).contains(&at) && !(from..=to).contains(&index) && from != to {
            step_off(tag, &structure.frames, at, from, to);
        }
    }
    shift(&mut structure.frames, at, index)?;
    for (tag, &(from, to)) in structure.tags.iter_mut().zip(&spans) {
        if (from..=to).contains(&at) && (from..=to).contains(&index) {
            (tag.from, tag.to) = (structure.frames[from].id, structure.frames[to].id);
        }
    }
    Ok(())
}

/// Кадр сейчас удалят: теги отступают на соседние кадры, а тег из одного этого кадра исчезает.
pub fn before_delete(tx: &mut Transaction, at: usize) {
    let structure = tx.structure();
    let spans: Vec<(usize, usize)> = structure.tags.iter().map(|tag| structure.span(tag)).collect();
    let mut spans = spans.into_iter();
    let frames = &structure.frames;
    structure.tags.retain_mut(|tag| {
        let Some((from, to)) = spans.next() else { return true };
        step_off(tag, frames, at, from, to);
        (from, to) != (at, at)
    });
}

/// Если тег начинается или кончается на кадре `at`, сдвигает этот край внутрь.
fn step_off(tag: &mut Tag, frames: &[crate::Frame], at: usize, from: usize, to: usize) {
    if from == at && from < to {
        tag.from = frames[from + 1].id;
    }
    if to == at && from < to {
        tag.to = frames[to - 1].id;
    }
}
