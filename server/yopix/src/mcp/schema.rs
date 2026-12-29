//! Схемы инструментов покороче: клиент кладёт их в каждый разговор, и лишние слова занимают место.

use serde_json::{Map, Value};

/// Убирает то, что ничего не говорит о смысле поля: «или null» у необязательных, размер числа, пустое значение по умолчанию.
pub fn slim(schema: &mut Map<String, Value>) {
    for word in ["format", "title", "$schema"] {
        if schema.get(word).is_some_and(Value::is_string) {
            schema.remove(word);
        }
    }
    if schema.get("default").is_some_and(|value| value.is_null() || value == false || value == 0 || value.as_array().is_some_and(Vec::is_empty)) {
        schema.remove("default");
    }
    if schema.get("minimum").is_some_and(|value| value == 0) {
        schema.remove("minimum");
    }
    if schema.get("const").is_some_and(Value::is_string) {
        schema.remove("type");
    }
    if let Some(Value::Array(kinds)) = schema.get_mut("type") {
        kinds.retain(|kind| kind != "null");
        if let [only] = &kinds[..] {
            let only = only.clone();
            schema.insert("type".into(), only);
        }
    }
    if let Some(Value::Array(options)) = schema.get_mut("anyOf") {
        options.retain(|option| option["type"] != "null");
        if let [Value::Object(only)] = &options[..] {
            let only = only.clone();
            schema.remove("anyOf");
            only.into_iter().for_each(|(name, value)| { schema.entry(name).or_insert(value); });
        }
    }
    for value in schema.values_mut() {
        inside(value);
    }
}

fn inside(value: &mut Value) {
    match value {
        Value::Object(map) => slim(map),
        Value::Array(list) => list.iter_mut().for_each(inside),
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn keeps_the_meaning() {
        let mut schema = json!({ "$schema": "x", "properties": {
            "title": { "type": ["string", "null"], "description": "Имя", "default": null },
            "size": { "type": "integer", "format": "uint32", "minimum": 0, "default": 1 },
            "tag": { "anyOf": [{ "$ref": "#/$defs/Tag" }, { "type": "null" }], "description": "Тег" },
            "ref": { "anyOf": [{ "type": "integer" }, { "type": "string" }] },
        } });
        slim(schema.as_object_mut().unwrap());
        assert_eq!(schema, json!({ "properties": {
            "title": { "type": "string", "description": "Имя" },
            "size": { "type": "integer", "default": 1 },
            "tag": { "$ref": "#/$defs/Tag", "description": "Тег" },
            "ref": { "anyOf": [{ "type": "integer" }, { "type": "string" }] },
        } }));
    }
}
