# YoPix: ядро и сервер

Пиксельный редактор, в котором человек рисует в браузере, а Claude через MCP. План и решения: `yopix/ROADMAP.md`.

- `core/`: ядро. Документ, команды, рисование, сборка кадра, отмена.
- `files/`: файлы. Свой `.yopix`, PNG, GIF, листы кадров. Работает с байтами в памяти.
- `wasm/`: то же ядро для браузера. Собранный файл лежит в `yopix/core.wasm`.

- `src/`: сервер. Рисунки на диске, HTTP API для редактора, поток изменений.

```sh
cd server/yopix
cargo test --locked
cargo clippy --all-targets --locked
YOPIX_TOKEN=любые-двадцать-четыре-знака ALLOWED_ORIGINS='http://localhost:*' cargo run   # сервер на порту 8122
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

## Файлы

`.yopix` это обычный ZIP. Что внутри, описано в начале `files/src/yopix.rs`; версия формата лежит в `project.json` и растёт,
когда старый YoPix уже не смог бы открыть новый файл. Один и тот же документ всегда даёт один и тот же файл.

Чужому файлу программа не верит: размеры, число слоёв и кадров, ссылки и палитра проверяются до чтения пикселей, распаковка
останавливается на обещанном размере, контрольные суммы сверяются. Имена внутри архива никогда не становятся путями на диске.

Экспорт (`files/src/export.rs`): `png`, `gif`, `sequence` (PNG в ZIP), `sheet` (PNG и JSON). JSON листа записан в том же виде,
что у TexturePacker («JSON array»). В настоящих движках он пока не проверен.

ZIP свой (`files/src/archive.rs`): крейт `zip` в браузерной сборке требует wasm-bindgen. В тестах архивы сверяются с ним.

## Сервер

Адреса и вид запросов описаны в начале `src/api.rs`, настройки в начале `src/main.rs`, папки на диске в `src/store.rs`.

- **Доступ.** Один токен на всех: `Authorization: Bearer …`. Без `YOPIX_TOKEN` сервер отвечает только на `/healthz`. Это закрытая
  установка для себя, а не OAuth. После 10 неверных токенов с одного адреса пауза 15 минут. Из браузера пускают только сайты из `ALLOWED_ORIGINS`.
- **Версии.** Изменение называет версию, которую видел клиент. Версия другая: 409 и нынешний номер. Ключ `key` делает повтор
  после обрыва безопасным: сервер вернёт прежний ответ.
- **Запись.** Каждое изменение сразу на диске, через временный файл. Не записалось: в памяти тоже остаётся прежнее, ответ 507.
  Раз в десять минут прежний файл откладывается (последние пять); если нынешний испортится, сервер откроет отложенный. Удалённое 30 дней лежит в `trash/`.
- **События** несут сам шаг: ядро у всех одно, поэтому редактор повторяет его у себя и не качает рисунок заново.
- **Отмена** общая на рисунок: человек может отменить шаг Claude и наоборот. Историю помнит память сервера, перезапуск её стирает.

Как редактор работает со всем этим, написано в начале `yopix/js/sync.js`. Правки без связи ждут в очереди и переживают перезагрузку
страницы. Если рисунок тем временем изменили, а правки не пересеклись, моя повторяется поверх чужой. Если пересеклись, мой вариант
открывается соседней вкладкой, и человек решает сам.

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
| `duplicate_layer` | `layer`, `name?`, `as?`: копия встаёт над образцом |
| `merge_layer_down` | `layer`: во всех кадрах сразу |
| `duplicate_frame` | `frame`, `link?`, `as?`: копия встаёт следом; `link` связывает содержимое, а не копирует |
| `copy_cel` | `layer`, `frame`, `to_layer?`, `to_frame?`, `move?` |
| `create_tag` | `name`, `from`, `to`, `direction?` (`forward`, `reverse`, `ping_pong`), `repeat?` (0: без конца) |
| `set_tag` | `tag`, `name?`, `from?`, `to?`, `direction?`, `repeat?` |
| `delete_tag` | `tag` |
| `draw_path` | `layer`, `frame`, `points` (`[[x, y], …]`), `color`, `closed?`, `size?` (1–64), `brush?` (`square`, `round`), `pixel_perfect?`, `ink?` |
| `draw_rectangle`, `draw_ellipse` | `layer`, `frame`, `x`, `y`, `width`, `height`, `color`, `filled?`, `ink?` |
| `draw_polygon` | `layer`, `frame`, `points`, `color`, `filled?`, `ink?` |
| `draw_rows` | `layer`, `frame`, `rows` (`["..aab.."]`), `legend` (`{"a": "#ffcc99"}`), `x?`, `y?`, `ink?` |
| `draw_bitmap` | `layer`, `frame`, `x`, `y`, `width`, `height`, `data` (base64), `format?` (`rgba`, `indexed`), `nearest?`, `place?`, `ink?` |
| `fill` | `layer`, `frame`, `color`, `ink?`: всё выделенное |
| `fill_area` | `layer`, `frame`, `x`, `y`, `color`, `tolerance?`, `contiguous?`, `all_layers?`, `ink?` |
| `replace_color` | `from`, `to`, `tolerance?`, `layer?`, `frame?` |
| `select` | `area`, `mode?` (`replace`, `add`, `subtract`, `intersect`) |
| `mirror` | `x?`, `y?`: сумма координат двух зеркальных пикселей |
| `transform` | `layer`, `frame`, `place?`, `copy?` |
| `resize_canvas` | `width`, `height`, `x?`, `y?`: где окажется прежний левый верхний угол |
| `scale_sprite` | `width`, `height` |
| `rename_sprite` | `name` |
| `set_palette` | `colors` (`["#rrggbb", …]`) |

- **Слой и кадр** задаются номером или временным именем: `"as": "$hair"` в `create_layer`, потом `"layer": "$hair"`.
  Имя живёт до конца пакета.
- **Цвет**: `#rrggbb`, `#rrggbbaa` или номер в палитре. В индексном документе цвет обязан быть в палитре.
- **`ink`**: `over` кладёт цвет поверх, `replace` вместо старого. Ластик: `"color": "#00000000", "ink": "replace"`.
- **Мазок** карандаша это один `draw_path` со всеми точками. Полупрозрачный мазок не темнеет там, где пересёк себя.
- **`select` и `mirror`** действуют до конца пакета и сами документ не меняют. `area` это объект с полем `shape`:
  `all`, `none`, `invert`, `rectangle`, `ellipse`, `polygon` (`points`), `color` (палочка: `layer`, `frame`, `x`, `y`, `tolerance?`,
  `contiguous?`, `all_layers?`), `cel` (`layer`, `frame`), `runs` (`[[x, y, длина], …]`), `grow` (`by`, отрицательное сужает).
- **`place`**: `dx`, `dy`, `flip_x`, `flip_y`, `width`, `height`, `angle` (градусы по часовой стрелке), `smooth` (ровные края
  при косом повороте). Порядок всегда один: отразить, растянуть, повернуть, сдвинуть.
- **Рисование за краем холста** обрезается. Уже нарисованное, если его сдвинуть за край, сохраняется.
