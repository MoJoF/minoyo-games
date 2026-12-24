//! Изменения состояния: сервер шлёт не всё состояние, а разницу с прошлым. Формат — client/src/net/delta.js.
//!
//!   { $v: значение }                      — заменить целиком;
//!   { $o: { ключ: узел }, $x?: [ключи] }  — объект: изменённые и удалённые ключи;
//!   { $a: [[индекс, узел], …] }           — массив той же длины: изменённые элементы;
//!   { $k: [[id, узел], …], $d?, $ids? }   — массив объектов с разными id, состав или порядок которых изменился.

use std::collections::{HashMap, HashSet};

use crate::json::{Key, J};
use crate::obj;

fn ids_of(list: &[J]) -> Option<Vec<&str>> {
    let mut seen = HashSet::with_capacity(list.len());
    list.iter()
        .map(|item| {
            let id = item.get("id")?.str()?;
            seen.insert(id).then_some(id)
        })
        .collect()
}

fn whole(value: &J) -> J {
    obj! { "$v" => value.clone() }
}

fn id_list(ids: &[&str]) -> J {
    J::Arr(ids.iter().map(|id| J::from(id.to_string())).collect())
}

fn diff_by_id(before: &[J], after: &[J], before_ids: &[&str], after_ids: &[&str]) -> J {
    let old: HashMap<&str, &J> = before_ids.iter().copied().zip(before).collect();
    let now: HashSet<&str> = after_ids.iter().copied().collect();
    let mut changes = Vec::new();
    for (id, item) in after_ids.iter().zip(after) {
        let node = match old.get(id) {
            Some(previous) => diff(previous, item),
            None => Some(whole(item)),
        };
        if let Some(node) = node {
            changes.push(J::Arr(vec![J::from(id.to_string()), node]));
        }
    }
    let mut result = obj! { "$k" => changes };
    let (kept, removed): (Vec<&str>, Vec<&str>) = before_ids.iter().partition(|id| now.contains(*id));
    if !removed.is_empty() {
        result.push("$d", id_list(&removed));
    }
    // Оставшиеся в прежнем порядке, новые — в конце: порядок восстанавливается без $ids.
    let added = after_ids.iter().copied().filter(|id| !old.contains_key(id));
    if !kept.iter().copied().chain(added).eq(after_ids.iter().copied()) {
        result.push("$ids", id_list(after_ids));
    }
    result
}

/// Разница между прошлым и новым состоянием; None — изменений нет.
pub fn diff(before: &J, after: &J) -> Option<J> {
    match (before, after) {
        (J::Arr(before), J::Arr(after)) => {
            if !after.is_empty() {
                if let (Some(before_ids), Some(after_ids)) = (ids_of(before), ids_of(after)) {
                    if before_ids != after_ids {
                        return Some(diff_by_id(before, after, &before_ids, &after_ids));
                    }
                }
            }
            if before.len() != after.len() {
                return Some(obj! { "$v" => after.clone() });
            }
            let changes: Vec<J> = before
                .iter()
                .zip(after)
                .enumerate()
                .filter_map(|(i, (a, b))| diff(a, b).map(|node| J::Arr(vec![J::from(i), node])))
                .collect();
            (!changes.is_empty()).then(|| obj! { "$a" => changes })
        }
        (J::Obj(before_fields), J::Obj(after_fields)) => {
            let mut changed: Vec<(Key, J)> = Vec::new();
            for (i, (key, value)) in after_fields.iter().enumerate() {
                // Ключи обычно стоят на тех же местах — поиск нужен редко.
                let previous = match before_fields.get(i) {
                    Some((k, v)) if k == key => Some(v),
                    _ => before.get(key),
                };
                let node = match previous {
                    Some(previous) => diff(previous, value),
                    None => Some(whole(value)),
                };
                if let Some(node) = node {
                    changed.push((key.clone(), node));
                }
            }
            let removed: Vec<J> =
                before_fields.iter().filter(|(key, _)| after.get(key).is_none()).map(|(key, _)| J::Str(key.clone())).collect();
            if changed.is_empty() && removed.is_empty() {
                return None;
            }
            let mut node = obj! { "$o" => J::Obj(changed) };
            if !removed.is_empty() {
                node.push("$x", removed);
            }
            Some(node)
        }
        _ => (before != after).then(|| whole(after)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::json::parse;

    fn check(before: &str, after: &str, expected: &str) {
        let node = diff(&parse(before).unwrap(), &parse(after).unwrap());
        assert_eq!(node.map_or("нет".into(), |n| n.to_string()), expected);
    }

    #[test]
    fn nodes() {
        check(r#"{"a":1,"b":[1,2]}"#, r#"{"a":1,"b":[1,2]}"#, "нет");
        check(r#"{"a":1,"b":2}"#, r#"{"a":3}"#, r#"{"$o":{"a":{"$v":3}},"$x":["b"]}"#);
        check("[1,2,3]", "[1,5,3]", r#"{"$a":[[1,{"$v":5}]]}"#);
        check("[1,2,3]", "[1]", r#"{"$v":[1]}"#);
        check(r#"[{"id":"a","n":1},{"id":"b"}]"#, r#"[{"id":"b"},{"id":"c"}]"#, r#"{"$k":[["c",{"$v":{"id":"c"}}]],"$d":["a"]}"#);
        check(r#"[{"id":"a"},{"id":"b"}]"#, r#"[{"id":"b"},{"id":"a"}]"#, r#"{"$k":[],"$ids":["b","a"]}"#);
        check(r#"[{"id":"a"}]"#, "[]", r#"{"$v":[]}"#);
    }
}
