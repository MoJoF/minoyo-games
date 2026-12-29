# Команды ядра YoPix

Пакет это список JSON-объектов с полем `type`. Поля со знаком `?` можно не указывать. Незнакомое поле считается ошибкой.

| Команда | Поля |
|---|---|
| `create_layer` | `name`, `index?` (место снизу, без него наверх), `parent?` (группа), `kind?` (`paint`, `group`, `reference`, `tilemap`), `tileset?` (для `tilemap`), `as?` |
| `set_layer` | `layer`, `name?`, `visible?`, `locked?`, `opacity?` (0–255), `blend?`, `reference?` |
| `move_layer` | `layer`, `index` (среди слоёв той же группы), `parent?` (0 выносит из групп) |
| `group_layers` | `layers`, `name`, `as?` |
| `ungroup` | `layer` |
| `flatten` | `layer?`: группу в один слой, без `layer` весь рисунок |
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
| `draw_brush` | `layer`, `frame`, `points`, `rows`, `legend`, `spacing?` (0: только в точках), `color?` (от картинки берётся форма), `ink?` |
| `draw_gradient` | `layer`, `frame`, `from`, `to` (точки), `colors` (от двух), `radial?`, `dither?`, `smooth?`, `ink?` |
| `draw_text` | `layer`, `frame`, `x`, `y`, `text`, `color`, `scale?` (1–16), `ink?`: встроенный пиксельный шрифт, прописная буква 7 пикселей |
| `outline` | `layer`, `frame`, `color`, `inside?`, `corners?`, `selection?`, `ink?` |
| `draw_bitmap` | `layer`, `frame`, `x`, `y`, `width`, `height`, `data` (base64), `format?` (`rgba`, `indexed`), `nearest?`, `place?`, `ink?` |
| `fill` | `layer`, `frame`, `color`, `ink?`: всё выделенное |
| `fill_area` | `layer`, `frame`, `x`, `y`, `color`, `tolerance?`, `contiguous?`, `all_layers?`, `ink?` |
| `replace_color` | `from`, `to`, `tolerance?`, `layer?`, `frame?` |
| `select` | `area`, `mode?` (`replace`, `add`, `subtract`, `intersect`) |
| `mirror` | `x?`, `y?` (сумма координат двух зеркальных пикселей), `turns?` (1, 2, 4: повторы поворотом вокруг середины) |
| `tile` | `x?`, `y?`: что ушло за край, появляется с другой стороны |
| `dither` | `pattern`, `level?` (0–100, обычно 50), `second?`: узор для линий, фигур и ведра |
| `shade` | `colors`: линии, фигуры и ведро сдвигают пиксель на следующий цвет ряда; пустой ряд выключает |
| `transform` | `layer`, `frame`, `place?`, `copy?` |
| `resize_canvas` | `width`, `height`, `x?`, `y?`: где окажется прежний левый верхний угол |
| `scale_sprite` | `width`, `height` |
| `rename_sprite` | `name` |
| `set_palette` | `colors` (`["#rrggbb", …]`), `remap?`: пиксели сохраняют цвет, а не номер |
| `collect_palette` | `max` (1–256): палитра из цветов рисунка |
| `apply_palette` | `layer?`, `frame?`, `dither?`, `strength?`: каждый цвет заменяется ближайшим из палитры |
| `convert_mode` | `mode` (`rgba`, `indexed`, `grayscale`), `dither?`, `strength?` |
| `create_tileset` | `name`, `width`, `height` (2–256), `as?` |
| `set_tileset`, `delete_tileset` | `tileset`; у первой ещё `name` |
| `add_tile` | `tileset`, `index?`, `like?` (копия тайла, можно повёрнутая), `rows?`, `legend?` |
| `set_tile` | `tileset`, `tile`, `index?` (место в наборе), `rows?`, `legend?` (нарисовать заново) |
| `delete_tile` | `tileset`, `tile`, `replace?`: что встанет вместо него на картах |
| `merge_tiles` | `tileset`, `mirrored?`: оставить один тайл из одинаковых |
| `cut_tiles` | `tileset`, `width`, `height`, `data`, `format`, `margin?`, `gap?`, `unique?` (да), `nearest?`: нарезать картинку |
| `place_tiles` | `layer`, `frame`, `x`, `y` (в клетках), `rows` (`[[1, 2, null]]`), `width?`, `height?`, `flood?` |
| `layer_to_tiles` | `layer`, `tileset`, `mirrored?`: обычный слой становится картой |
| `layer_to_pixels` | `layer`: карта становится обычным слоем |
| `create_slice` | `name`, `x`, `y`, `width`, `height`, `center?`, `pivot?` |
| `set_slice` | `slice`, `name?`, `x?`, `y?`, `width?`, `height?`, `center?`, `pivot?` (null убирает) |
| `delete_slice` | `slice` |

- **Слой и кадр** задаются номером или временным именем: `"as": "$hair"` в `create_layer`, потом `"layer": "$hair"`.
  Имя живёт до конца пакета.
- **Цвет**: `#rrggbb`, `#rrggbbaa` или номер в палитре. В индексном документе цвет обязан быть в палитре.
- **`ink`**: `over` кладёт цвет поверх, `replace` вместо старого. Ластик: `"color": "#00000000", "ink": "replace"`.
- **Мазок** карандаша это один `draw_path` со всеми точками. Полупрозрачный мазок не темнеет там, где пересёк себя.
- **`select`, `mirror`, `tile`, `dither` и `shade`** действуют до конца пакета и сами документ не меняют. `area` это объект с полем `shape`:
  `all`, `none`, `invert`, `rectangle`, `ellipse`, `polygon` (`points`), `color` (палочка: `layer`, `frame`, `x`, `y`, `tolerance?`,
  `contiguous?`, `all_layers?`), `cel` (`layer`, `frame`), `runs` (`[[x, y, длина], …]`), `grow` (`by`, отрицательное сужает).
- **Группа** это слой с `kind: "group"`. Её содержимое стоит в списке сразу под ней, у вложенных слоёв `parent` равен её номеру.
  Замок и видимость группы действуют на всё внутри. Пока у группы полная непрозрачность и обычное наложение, она ничего не меняет в картинке;
  иначе её слои сначала складываются отдельно. **Образец** (`reference`) виден в редакторе, но не попадает в файлы.
- **`blend`**: `normal`, `multiply`, `screen`, `overlay`, `darken`, `lighten`, `color_dodge`, `color_burn`, `hard_light`, `soft_light`,
  `difference`, `exclusion`, `hue`, `saturation`, `color`, `luminosity`, `addition`, `subtract`, `divide`.
- **Узор** (`dither`, `pattern`): `none`, `bayer2` (на половине шахматная доска), `bayer4`, `bayer8`, `lines`.
- **`place`**: `dx`, `dy`, `flip_x`, `flip_y`, `width`, `height`, `angle` (градусы по часовой стрелке), `smooth` (ровные края
  при косом повороте). Порядок всегда один: отразить, растянуть, повернуть, сдвинуть.
- **Тайлы.** У каждого набора свои номера тайлов: 1, 2, 3 по порядку добавления; они не меняются от перестановки. Клетка карты это номер,
  0 (пусто) или `{"tile": 3, "flip_x": true, "flip_y": true, "turn": true}`; в `place_tiles` null оставляет клетку прежней.
  `turn` меняет местами строки и столбцы, отражения идут после. С `width` и `height` узор из `rows` повторяется на столько клеток.
  Обычные инструменты на слое-карте рисуют в самих тайлах: правка видна везде, где тайл стоит, а в пустых клетках появляются новые.
- **Области** (`slice`): `center` (`[x, y, ширина, высота]`) это середина рамки, которая тянется, `pivot` (`[x, y]`) точка опоры;
  оба от угла области. Они попадают в JSON листа кадров.
- **Рисование за краем холста** обрезается. Уже нарисованное, если его сдвинуть за край, сохраняется.
