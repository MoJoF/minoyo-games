# YoPix: ядро и сервер

Пиксельный редактор, в котором человек рисует в браузере, а Claude через MCP. План и решения: `yopix/ROADMAP.md`.

- `core/`: ядро. Документ, команды, рисование, сборка кадра, отмена.
- `wasm/`: то же ядро для браузера. Собранный файл лежит в `yopix/core.wasm`.

Сервер появится на этапе 6.

```sh
cd server/yopix
cargo test --locked
cargo clippy --all-targets --locked
sh build-wasm.sh        # после любой правки core/ или wasm/: пересобрать yopix/core.wasm и закоммитить
```

Браузер и сервер обязаны рисовать одинаково. За этим следят образцы `core/tests/golden.json`: их проверяют и
`core/tests/golden.rs`, и `yopix/tests/core.test.js`.

## Как пользоваться ядром

```rust
let doc = Document::new("Герой", 64, 64, ColorMode::Rgba, vec![], &limits)?;
let mut editor = Editor::new(doc, limits);
let outcome = editor.apply(editor.document().revision(), &commands)?;   // целиком или никак
editor.undo(outcome.revision)?;
let pixels = compose(editor.document(), FrameId(1), editor.document().canvas())?;   // RGBA
```

- Любое изменение требует ожидаемую версию. Не та версия: ошибка `conflict`, документ не тронут.
- Пакет это один шаг отмены. Если он ничего не изменил, шага нет и версия прежняя.
- В ответе есть номера созданного и области, которые надо перерисовать. `structure: true` значит перерисовать всё.
- `dry_run` проверяет пакет, ничего не меняя.
- У ошибки есть постоянный `code()` и понятный текст.

## Команды

Пакет это список JSON-объектов с полем `type`. Поля со знаком `?` можно не указывать. Незнакомое поле считается ошибкой.

| Команда | Поля |
|---|---|
| `create_layer` | `name`, `index?` (место снизу, без него наверх), `as?` |
| `set_layer` | `layer`, `name?`, `visible?`, `locked?`, `opacity?` (0–255) |
| `move_layer` | `layer`, `index` |
| `delete_layer` | `layer` |
| `create_frame` | `index?`, `duration_ms?` (100), `as?` |
| `set_frame` | `frame`, `duration_ms` |
| `move_frame` | `frame`, `index` |
| `delete_frame` | `frame` |
| `set_cel` | `layer`, `frame`, `x?`, `y?`, `opacity?` |
| `delete_cel` | `layer`, `frame` |
| `link_cel` | `layer`, `frame`, `to`: кадр `to` показывает то же, что `frame` |
| `unlink_cel` | `layer`, `frame` |
| `draw_path` | `layer`, `frame`, `points` (`[[x, y], …]`), `color`, `closed?`, `ink?` |
| `draw_rectangle` | `layer`, `frame`, `x`, `y`, `width`, `height`, `color`, `filled?`, `ink?` |
| `set_palette` | `colors` (`["#rrggbb", …]`) |

- **Слой и кадр** задаются номером или временным именем: `"as": "$hair"` в `create_layer`, потом `"layer": "$hair"`.
  Имя живёт до конца пакета.
- **Цвет**: `#rrggbb`, `#rrggbbaa` или номер в палитре. В индексном документе цвет обязан быть в палитре.
- **`ink`**: `over` кладёт цвет поверх, `replace` вместо старого. Ластик: `"color": "#00000000", "ink": "replace"`.
- **Мазок** карандаша это один `draw_path` со всеми точками. Полупрозрачный мазок не темнеет там, где пересёк себя.
- **Рисование за краем холста** обрезается. Уже нарисованное, если его сдвинуть за край, сохраняется.
