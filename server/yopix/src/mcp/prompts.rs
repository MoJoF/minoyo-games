//! Заготовки заданий: пользователь выбирает их в своём клиенте, а Claude получает готовое описание работы.

/// Заготовка: имя, название, описание, поля и текст. Поле в тексте стоит в фигурных скобках.
pub struct Template {
    pub name: &'static str,
    pub title: &'static str,
    pub about: &'static str,
    /// Имя поля, пояснение, обязательно ли оно.
    pub fields: &'static [(&'static str, &'static str, bool)],
    pub text: &'static str,
}

const FINISH: &str = "Посмотри результат через preview целиком, в масштабе 1 и крупно с линейкой, проверь inspect и исправь найденное. В конце скажи размер, число слоёв, кадров и цветов и что получилось не так, как хотелось.";

pub const TEMPLATES: &[Template] = &[
    Template {
        name: "create_pixel_character",
        title: "Персонаж",
        about: "Нарисовать персонажа по описанию",
        fields: &[("description", "Кто это, во что одет, в какой позе", true), ("size", "Размер холста, например 48x48", false)],
        text: "Нарисуй в YoPix персонажа: {description}. Размер: {size}. Начни с силуэта, который узнаётся без подробностей. Тело, одежда, лицо и волосы на разных слоях.",
    },
    Template {
        name: "create_pixel_portrait",
        title: "Портрет",
        about: "Нарисовать портрет по описанию",
        fields: &[("description", "Кто это и какое настроение", true), ("size", "Размер холста, например 96x96", false)],
        text: "Нарисуй в YoPix портрет: {description}. Размер: {size}. Сначала общая форма головы и плеч и главный свет, потом черты лица. Глазам удели больше всего внимания и посмотри их крупно.",
    },
    Template {
        name: "create_item_sprite",
        title: "Предмет",
        about: "Нарисовать предмет для игры",
        fields: &[("description", "Что за предмет", true), ("size", "Размер холста, например 16x16", false)],
        text: "Нарисуй в YoPix предмет для игры: {description}. Размер: {size}. Прозрачный фон, понятная форма, один источник света. Проверь, что предмет читается в масштабе 1 на тёмном и на светлом фоне (background в preview).",
    },
    Template {
        name: "animate_sprite",
        title: "Анимация",
        about: "Оживить готовый рисунок: ходьба, ожидание, удар и другое",
        fields: &[("project", "Имя или номер рисунка", true), ("motion", "Движение: ходьба, ожидание, удар…", true), ("frames", "Сколько кадров", false)],
        text: "Открой рисунок {project} в YoPix и сделай анимацию: {motion}. Кадров: {frames}. Найди ключевые позы, нарисуй их, потом промежуточные. Неподвижные слои свяжи. Поставь тег с именем движения и подбери длительности. Проверь preview_animation и inspect_animation: пропорции и опора не должны прыгать.",
    },
    Template {
        name: "prepare_game_spritesheet",
        title: "Лист кадров",
        about: "Проверить анимации и выгрузить лист кадров для движка",
        fields: &[("project", "Имя или номер рисунка", true), ("engine", "Для какого движка", false)],
        text: "Подготовь рисунок {project} из YoPix для игры. Движок: {engine}. Проверь теги, длительности и пустые кадры, потом выгрузи лист кадров с JSON (export, format: sheet) и скажи, как его подключить.",
    },
    Template {
        name: "optimize_sprite_palette",
        title: "Палитра",
        about: "Сократить и привести в порядок цвета",
        fields: &[("project", "Имя или номер рисунка", true), ("colors", "Сколько цветов оставить", false)],
        text: "Приведи в порядок цвета рисунка {project} в YoPix. Сколько оставить: {colors}. Найди через inspect почти одинаковые и редкие цвета, замени их через replace_color, собери палитру из оставшихся по оттенкам от тёмного к светлому. Картинка должна остаться узнаваемой: сравни до и после.",
    },
    Template {
        name: "inspect_sprite_quality",
        title: "Разбор",
        about: "Честно разобрать рисунок, ничего не меняя",
        fields: &[("project", "Имя или номер рисунка", true)],
        text: "Разбери рисунок {project} в YoPix и ничего в нём не меняй. Посмотри целиком, в масштабе 1 и крупно, проверь inspect. Скажи о силуэте, свете, цветах, контурах и мусорных пикселях, а потом назови три правки, которые дадут больше всего, с координатами.",
    },
    Template {
        name: "refine_pixel_art",
        title: "Доработка",
        about: "Улучшить готовый рисунок, сохранив замысел",
        fields: &[("project", "Имя или номер рисунка", true), ("wishes", "Что улучшить", false)],
        text: "Доработай рисунок {project} в YoPix. Пожелания: {wishes}. Сделай копию через duplicate_project и работай в ней. Сохрани замысел и узнаваемость: ровные контуры, единый свет, меньше случайных пикселей.",
    },
];

/// Подставляет поля. Что не указали, Claude решит сам.
pub fn fill(template: &Template, get: impl Fn(&str) -> Option<String>) -> String {
    let text = template.fields.iter().fold(template.text.to_string(), |text, (name, _, _)| {
        text.replace(&format!("{{{name}}}"), &get(name).filter(|v| !v.trim().is_empty()).unwrap_or_else(|| "реши сам".into()))
    });
    format!("{text}\n\n{FINISH}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_field_is_used() {
        for template in TEMPLATES {
            for (name, _, _) in template.fields {
                assert!(template.text.contains(&format!("{{{name}}}")), "{}: {name}", template.name);
            }
            assert!(!fill(template, |_| None).contains('{'), "{}", template.name);
        }
    }
}
