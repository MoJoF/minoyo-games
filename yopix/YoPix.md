# YoPix — единая техническая спецификация

**Версия:** 5.0  
**Статус:** целевая спецификация продукта и задание для Claude Code  
**Репозиторий:** `MoJoF/minoyo-games`  
**Продукт:** профессиональный браузерный Pixel Art Editor с полноценным управлением через MCP  
**Сервер:** Rust / Axum / Tokio  
**Внутренний порт сервера:** `8122`  
**Клиент:** HTML5, CSS3, Vanilla JavaScript, Canvas 2D  
**Главный AI-сценарий:** Claude сам создаёт и редактирует графику, используя инструменты YoPix через MCP. Встроенная генеративная модель изображений не требуется.

> Этот документ описывает целевое состояние и порядок его достижения. Перечисленные функции не считаются существующими, пока они не реализованы, не протестированы и не задокументированы в репозитории.

---

# 1. Главная идея продукта

YoPix — графический редактор для создания профессиональной пиксельной графики: персонажей, предметов, окружения, тайлсетов, интерфейсов, спрайтов и покадровых анимаций.

YoPix должен быть пригоден для двух равноправных способов работы:

1. **GUI:** человек рисует в браузере с помощью инструментов редактора.
2. **MCP:** Claude Code и другие MCP-клиенты управляют тем же документом через тот же графический движок.

Это не два редактора и не две реализации графических операций. Это два интерфейса к одному Core.

```text
                         YO PIX
                            │
              ┌─────────────┴─────────────┐
              │                           │
          BROWSER GUI                 MCP CLIENT
       Человек рисует                 Claude рисует
              │                           │
       GUI Adapter / API             MCP Adapter
              │                           │
              └─────────────┬─────────────┘
                            │
                     YO PIX CORE
              единая модель документа
           единые команды и проверки данных
               единый Undo / Redo
                            │
              ┌─────────────┴─────────────┐
              │                           │
          Rust Server               Rust Core → WASM
        Native Core/API             Browser Runtime
              │                           │
              └─────────────┬─────────────┘
                            │
                     Project Storage
```

**Ключевой принцип:** всё существенное, что человек может сделать с графическим документом через GUI, должно быть доступно через Core API и MCP. Чисто визуальные действия интерфейса (перемещение панели, изменение размера окна, открытие меню) не обязаны иметь MCP-команду.

## 1.1. Роль Claude

YoPix не генерирует рисунки вместо Claude и не требует собственной генеративной модели.

Claude выступает художником и оператором редактора:

- понимает описание пользователя;
- планирует композицию и разрешение;
- определяет палитру и структуру слоёв;
- рисует через графические MCP-инструменты;
- получает реальный Preview;
- увеличивает фрагменты и проверяет детали;
- исправляет пиксели, формы и цвета;
- создаёт кадры анимации;
- сохраняет проект и экспортирует игровые ресурсы.

YoPix предоставляет точные, быстрые и предсказуемые инструменты для исполнения этих действий.

## 1.2. Что YoPix не обязан делать

- Не обязан содержать собственную LLM.
- Не обязан содержать собственную модель генерации изображений.
- Не обязан зависеть от ComfyUI, Stable Diffusion или облачного Image Generation API.
- Не должен выдавать простую растеризацию случайного изображения за качественный Pixel Art.
- Не должен обещать художественное качество без визуального контроля и итераций.

Внешние генераторы изображений могут быть добавлены позднее как необязательные импортеры/провайдеры. Они не являются частью основного Core и не должны блокировать MVP.

---

# 2. Репозиторий и обязательная интеграция в Minoyo Games

YoPix разрабатывается **только внутри существующего репозитория** `MoJoF/minoyo-games`.

Новый репозиторий, отдельная платформа, второй VPS и независимая инфраструктура не создаются.

## 2.1. Целевое расположение

```text
minoyo-games/
├── .claude/
│   └── skills/
│       └── yopix-art/                 # инструкции для Claude Code по работе с YoPix
├── .github/
│   ├── map.mjs                        # существующая карта зависимостей
│   ├── check-site.mjs                 # существующая проверка сайта
│   └── workflows/                     # существующие CI-процессы
├── CLAUDE.md                          # существующие правила репозитория
├── ARCHITECTURE.md                    # существующая архитектура клиентских проектов
├── sw.js                              # единый Service Worker сайта
├── yopix/                             # браузерный редактор
│   ├── index.html
│   ├── texts.js
│   ├── css/
│   ├── js/
│   ├── assets/
│   └── tests/                         # только если это соответствует принятой структуре
└── server/
    ├── docker-compose.yml             # существующий Compose; только расширить
    ├── Caddyfile                      # существующий reverse proxy; только расширить
    ├── .env.example                   # добавить переменные YoPix
    ├── update.sh                      # существующий сценарий деплоя
    ├── backup.sh                      # существующий сценарий резервного копирования
    └── yopix/                         # один Rust backend
        ├── Cargo.toml
        ├── Cargo.lock
        ├── Dockerfile
        ├── README.md
        └── src/
            ├── main.rs
            ├── lib.rs
            ├── core/
            ├── document/
            ├── commands/
            ├── drawing/
            ├── selection/
            ├── animation/
            ├── palette/
            ├── tilemap/
            ├── format/
            ├── export/
            ├── storage/
            ├── api/
            ├── mcp/
            └── validation/
```

Это ориентир, а не требование создать каждую папку сразу. Создавай директории и файлы только по мере появления реальной функциональности.

## 2.2. До начала разработки Claude Code обязан

1. Прочитать корневые `CLAUDE.md` и `ARCHITECTURE.md`.
2. Изучить `server/README.md`, `server/docker-compose.yml`, `server/Caddyfile`, `server/.env.example`, `server/update.sh`, `server/backup.sh`.
3. Изучить `.github/map.mjs`, `.github/check-site.mjs`, `.github/workflows/` и `sw.js`.
4. Изучить хотя бы один существующий Rust-сервер в `server/` (например, `server/capture/` или `server/ideas/`) и его `Cargo.toml`, `Dockerfile`, `README.md`.
5. Проверить текущую структуру репозитория и убедиться, что предложенные пути не конфликтуют с уже появившимися файлами.
6. Составить краткую карту файлов, которые потребуется добавить или изменить.
7. Только после этого начинать реализацию.

Состояние репозитория могло измениться после подготовки этого документа. Фактический код и действующие правила репозитория имеют приоритет над устаревшим описанием в этом документе.

## 2.3. Что запрещено

- Создавать отдельный GitHub-репозиторий YoPix.
- Создавать второй `docker-compose.yml` для YoPix.
- Создавать второй Caddy/reverse proxy.
- Создавать отдельный сервер или VPS.
- Переносить backend на Node.js, Python или иной runtime.
- Добавлять PostgreSQL, Redis, MinIO, Kubernetes или микросервисную оркестрацию без доказанной необходимости и отдельного согласования.
- Перестраивать существующие игры или массово переписывать корневую инфраструктуру ради YoPix.
- Изменять `sw.js`, `Caddyfile`, общий Compose, CI или общие библиотеки без оценки влияния на остальные приложения.
- Создавать большое количество пустых каталогов и фиктивных модулей.
- Оставлять заглушки вместо заявленной работающей функциональности.

---

# 3. Зафиксированный технологический стек и развёртывание

| Область | Решение |
|---|---|
| Репозиторий | `MoJoF/minoyo-games` |
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| UI framework | Не использовать React/Vue/Angular |
| Canvas | Canvas 2D; `imageSmoothingEnabled = false` для пиксельного изображения |
| Backend | Rust |
| HTTP | Axum + Tokio, согласовать версии с существующими Rust-сервисами |
| MCP SDK | Официальный Rust SDK `rmcp` |
| MCP transport | Streamable HTTP |
| Внутренний порт | **8122** |
| Reverse proxy | Существующий Caddy |
| Frontend hosting | Существующий Cloudflare Pages |
| Deployment | Существующий `server/docker-compose.yml` |
| Project storage | Файлы в постоянном Docker Volume |
| Database в MVP | Не требуется |
| AI | Внешний MCP-клиент, например Claude Code; своей LLM нет |

## 3.1. Схема адресов

GUI публикуется в рамках существующего сайта:

```text
https://minoyo-games.pages.dev/yopix/
```

Backend и MCP доступны через существующий домен Caddy:

```text
https://market.aurora-friend.store/yopix/       # API и служебные endpoints
https://market.aurora-friend.store/yopix/mcp   # MCP Streamable HTTP
```

Rust-процесс слушает:

```text
0.0.0.0:8122
```

Порт `8122` — внутренний порт контейнера. Не публиковать его напрямую на host. Внешний TLS и маршрутизация остаются в существующем Caddy на 80/443.

Caddy должен направлять `/yopix/*` в сервис `yopix:8122`, удаляя префикс `/yopix` только если это соответствует выбранной реализации маршрутов. Маршрутизация должна быть проверена реальными HTTP-тестами, а не только конфигурацией.

## 3.2. Интеграция с Docker Compose

Добавить один сервис `yopix` в существующий `server/docker-compose.yml`:

- build context: `./yopix` относительно папки `server/`;
- container port: `8122`;
- `PORT=8122`;
- `DATA_DIR=/data`;
- постоянный volume `yopix-data:/data`;
- `ALLOWED_ORIGINS` из `server/.env`;
- `MCP_AUTH_TOKEN` или эквивалентный секрет из `.env`, если выбран токенный режим авторизации MVP;
- `RUST_LOG` для журналирования;
- healthcheck;
- `restart: unless-stopped`;
- без `ports:` наружу;
- `read_only: true`, если приложение может работать с writable `/data` и ограниченным временным каталогом;
- `cap_drop: [ALL]`, `no-new-privileges`, non-root user и разумные лимиты памяти/PIDs.

Не ломать существующие volumes и имена Compose project. Проверить фактическое имя нового volume и использовать именно его в backup script.

## 3.3. Caddy

Добавить отдельный маршрут `/yopix/*` до общего fallback-маршрута Supermarket. Не менять поведение существующих путей.

Обязательно проверить:

- `/yopix/healthz`;
- `/yopix/api/v1/...`;
- `/yopix/mcp`;
- WebSocket endpoint для уведомлений GUI, если он включён;
- передачу `Authorization`, `Origin`, `MCP-Protocol-Version`, `Accept` и других необходимых заголовков;
- корректную работу POST и SSE-ответов MCP через proxy.

## 3.4. Существующие скрипты и сайт

- `server/.env.example`: добавить только переменные, действительно необходимые YoPix.
- `server/README.md`: добавить сервис, адреса, команды, backup/restore и локальную разработку.
- `server/update.sh`: YoPix должен собираться существующим `docker compose up -d --build`; не добавлять отдельную процедуру деплоя.
- `server/backup.sh`: добавить резервную копию `yopix-data` и очистку старых архивов по принятой политике. Проверить восстановление.
- `sw.js`: добавить `/yopix/` и необходимые статические файлы в общий precache, обновить версию кеша.
- `.github/check-site.mjs`: включить YoPix в проверку клиентских файлов/офлайн-ресурсов в соответствии с реальной структурой.
- `.github/map.mjs`: проверить, что новые локальные импорты обнаруживаются; не добавлять YoPix в BY_HAND без причины.
- CI: добавить проверки Rust и клиента, не ухудшая проверки других игр.

---

# 4. Цели продукта и уровни готовности

YoPix должен развиваться до уровня профессионального Pixel Art Editor с функциональностью, достаточной для большинства рабочих процессов Aseprite. Это долгосрочная цель, не обещание полного совпадения функций в первой версии.

## 4.1. Уровень A — рабочее ядро

- Единая модель документа.
- RGBA и Indexed Color.
- Кадры, слои и Cel.
- Базовые инструменты рисования.
- Undo/Redo.
- Preview.
- Сохранение `.yopix`.
- Экспорт PNG.
- Rust API и MCP.
- GUI и MCP работают с одним документом.

## 4.2. Уровень B — профессиональный редактор

- Расширенные инструменты рисования.
- Selection и Transform.
- Groups, Blend Modes, Opacity, Linked Cels.
- Animation Tags и развитый Timeline.
- GIF, PNG Sequence, Sprite Sheet.
- Grayscale, палитры, цветовые операции.
- Custom Brushes, Symmetry, Dithering, Gradients.
- Полноценные горячие клавиши и настраиваемое рабочее пространство.

## 4.3. Уровень C — графика для разработки игр

- Tilesets и Tilemap Layers.
- Slices, Pivot Points, Nine-Slice.
- Метаданные экспорта.
- Атласы и оптимизация ресурсов.
- Шаблоны экспорта для игровых движков.
- Расширенные batch-операции.

## 4.4. Уровень D — совместимость и автоматизация

- Импорт `.ase` / `.aseprite`.
- Экспорт `.ase` / `.aseprite`, если корректная совместимость и ограничения формата подтверждены тестами.
- CLI/headless workflows.
- Скриптовая автоматизация, если будет оправдана.
- Расширенные MCP Resources и Prompts.
- Многодокументные и пакетные сценарии.

## 4.5. Приоритеты

| Приоритет | Значение |
|---|---|
| P0 | Архитектурный фундамент; без него дальнейшая работа создаст технический долг |
| P1 | Обязательное для первой полноценной версии редактора и MCP |
| P2 | Профессиональные возможности для повседневной работы |
| P3 | Расширенные функции, паритет и удобство |
| P4 | Необязательные расширения после подтверждения спроса |

Не пытаться реализовать уровни A–D одновременно. Переходить к следующему этапу только после прохождения критериев текущего этапа.

---

# 5. Архитектура: один Core, несколько адаптеров

## 5.1. Rust Core — источник истины

Core отвечает за:

- модель графического документа;
- хранение пиксельных данных в оперативной памяти;
- команды редактирования;
- геометрические алгоритмы;
- заливки и выделения;
- композицию слоёв;
- работу с кадрами и Cel;
- палитры и цветовые режимы;
- историю Undo/Redo;
- транзакции и проверку версий;
- импорт/экспорт;
- валидацию.

Core не должен зависеть от DOM, `window`, HTML, Canvas, WebSocket, Axum, MCP, файловой системы или конкретного UI.

## 5.2. Повторное использование Core в браузере

Целевой вариант — общий Rust Core, собираемый для двух окружений:

- native Rust для backend и MCP;
- WebAssembly для браузерного интерактивного редактирования.

Это позволяет использовать одну реализацию пиксельных алгоритмов и одну семантику команд.

Если WASM-сборка на конкретном этапе создаёт чрезмерные сложности, Claude Code должен сначала предложить минимальный технически обоснованный вариант и описать компромиссы. Нельзя незаметно создавать две разные реализации алгоритмов, которые со временем разойдутся.

Требования к WASM:

- общий код Core, а не порт отдельных похожих функций;
- явная граница между чистым Core и browser bindings;
- передача буферов без лишнего копирования;
- контроль памяти;
- тесты соответствия native и WASM поведения на одних входных данных;
- WASM не должен содержать серверные зависимости Axum/Tokio.

## 5.3. GUI Adapter

GUI отвечает только за:

- интерфейс и панели;
- ввод мыши, клавиатуры и пера;
- маршрутизацию пользовательских действий в Core;
- Canvas Renderer;
- отображение выделений, направляющих и preview форм;
- синхронизацию с серверным документом;
- управление раскладкой окон.

Не реализовывать внутри GUI собственные алгоритмы заливки, рисования линий, трансформации, palette quantization или composition, если они уже являются обязанностью Core.

## 5.4. HTTP API Adapter

HTTP API используется GUI и внешними интеграциями для:

- открытия и сохранения проектов;
- получения состояния и метаданных;
- загрузки/выгрузки файлов;
- синхронизации и проверки версий;
- выдачи Preview;
- аутентификации.

HTTP API не должен содержать дублирующую графическую бизнес-логику.

## 5.5. MCP Adapter

MCP Server — адаптер поверх Core/Application API. Он:

- объявляет Tools, Resources и Prompts;
- проверяет входные схемы и права;
- преобразует аргументы MCP в команды Core;
- вызывает общие application services;
- возвращает структурированные результаты и Image Content;
- не содержит самостоятельных реализаций рисования.

**Запрещено:** чтобы `draw_line` через GUI и `draw_line` через MCP использовали разные алгоритмы.

## 5.6. Application Services

Допускается тонкий прикладной слой между адаптерами и Core. Он координирует загрузку документа, транзакции, права, storage, version checks и уведомления. Это не место для дублирования пиксельных алгоритмов.

---

# 6. Модель графического документа

Правильная модель документа критична для профессиональной анимации и совместимости с форматами.

## 6.1. Sprite Document

Документ содержит:

- уникальный ID;
- имя;
- ширину и высоту;
- color mode;
- color profile;
- палитры;
- список слоёв;
- список кадров;
- Cel grid;
- animation tags;
- slices;
- tilesets и tilemap layers;
- метаданные;
- версию формата;
- revision/version для concurrency control.

## 6.2. Frame

Кадр содержит:

- ID и порядок;
- длительность в миллисекундах;
- ссылки на Cel соответствующих слоёв;
- дополнительные frame metadata, если нужны.

## 6.3. Layer

Слой содержит:

- ID;
- имя;
- тип: normal, background, tilemap, reference и другие поддерживаемые типы;
- видимость;
- блокировку;
- opacity;
- blend mode;
- порядок;
- parent/group ID;
- свойства continuous/selection restriction, если поддерживаются.

## 6.4. Cel — обязательная сущность

Cel — содержимое конкретного слоя в конкретном кадре. Не заменять Cel простым массивом RGBA, привязанным только к кадру.

Cel поддерживает:

- собственный ID;
- ссылку на слой и кадр;
- положение относительно canvas;
- локальные ширину и высоту;
- pixel data или tile references;
- opacity/свойства, предусмотренные моделью документа;
- пустое состояние;
- linked state и ссылку на исходный Cel;
- revision/metadata.

Linked Cels должны иметь определённую семантику редактирования: изменение источника отражается на связанных Cel; команда un-link создаёт независимую копию. Не допускать циклических ссылок.

## 6.5. Pixel Data

Модель пиксельных данных должна поддерживать:

- RGBA;
- Indexed Color (индексы палитры + прозрачный индекс);
- Grayscale;
- alpha/transparency;
- локальные размеры Cel и offset.

Не считать, что все документы всегда хранятся как единый RGBA-буфер. Необходима абстракция Pixel Storage, которая сохраняет особенности цветового режима.

## 6.6. Дополнительные сущности

Постепенно добавить:

- Animation Tag — именованный диапазон кадров с playback direction/repeat properties;
- Palette — набор цветов с именами и индексами;
- Slice — именованная область с pivot/nine-slice metadata;
- Tileset — набор повторно используемых тайлов фиксированного размера;
- Tilemap Layer — сетка ссылок на tile IDs;
- Reference Layer — референсное изображение, не участвующее в обычном экспорте;
- Color Profile — информация о цветовом пространстве.

## 6.7. Инварианты документа

- ID сущностей уникальны в пределах документа.
- Все ссылки указывают на существующие сущности.
- Удаление слоя/кадра корректно обрабатывает принадлежащие ему Cel.
- Linked Cel не образуют циклов.
- Размеры и offsets проходят проверку переполнений.
- Недопустимые индексы палитры отклоняются.
- Tile references указывают на существующие тайлы.
- Revision увеличивается при успешной модификации документа.
- Неуспешная транзакция не оставляет частично изменённое состояние.

---

# 7. Пиксельные алгоритмы и качество изображения

## 7.1. Общие требования

- Координаты целочисленные в pixel space.
- Внутренние алгоритмы детерминированы при одинаковых параметрах.
- Все операции имеют определённые правила clipping у границ canvas.
- Alpha blending должен быть документирован и покрыт тестами.
- Не допускать случайной интерполяции при обычном pixel-art scaling.
- Не использовать bilinear/bicubic smoothing для стандартного отображения пиксельной графики.
- Любая операция должна учитывать активный color mode и ограничения документа.

## 7.2. Базовые алгоритмы

Реализовать и протестировать:

- set/get pixel;
- raster line (Bresenham или эквивалентный проверенный алгоритм);
- rectangle outline/fill;
- ellipse outline/fill;
- polygon outline/fill;
- bucket fill (contiguous);
- global color fill/replace;
- flood fill с лимитами;
- alpha compositing;
- clipping;
- nearest-neighbor resize;
- horizontal/vertical flip;
- 90-degree и произвольные повороты с определённой политикой sampling;
- crop и canvas resize;
- copy/paste pixel region;
- selection masks.

## 7.3. Pixel Art Quality Tools

Постепенно реализовать:

- Pixel Perfect line cleanup;
- cluster-aware cleanup;
- outline generation;
- color replace/remap;
- palette reduction/quantization;
- dithering patterns и strength controls;
- ramps и shading helpers;
- tile seam inspection;
- symmetry drawing;
- tiled drawing mode;
- sprite silhouette metrics.

Автоматические проверки могут выявлять потенциальные проблемы, но не должны заявлять, что художественная композиция «правильная» только по техническим метрикам.

---

# 8. Инструменты рисования в GUI и Core

Все перечисленные операции должны быть командами Core и иметь соответствующие MCP-инструменты либо быть доступны через универсальный `apply_batch` с типизированными командами.

## 8.1. Базовые инструменты — P1

- Pencil / Pixel;
- Eraser;
- Eyedropper;
- Bucket Fill;
- Line;
- Rectangle Outline / Filled;
- Ellipse Outline / Filled;
- Polygon;
- Move;
- Selection;
- Copy / Cut / Paste;
- Zoom / Pan;
- Color Swap.

## 8.2. Продвинутые инструменты — P2/P3

- Custom Brush;
- Brush Stamp;
- Brush size/shape/spacing;
- Dithering;
- Gradient;
- Shading Ink или эквивалентные режимы ink;
- Symmetry: horizontal, vertical, radial;
- Tiled Drawing;
- Pixel Perfect;
- Magic Wand;
- Lasso;
- Contiguous/Non-contiguous selection;
- Stroke/Fill Selection;
- Outline/Border generation;
- Replace Color;
- Indexed palette remapping;
- Text tool с заранее определённой политикой шрифта и rasterization.

## 8.3. Инструментальные параметры

Параметры должны иметь строгие схемы, диапазоны и значения по умолчанию. Например:

- foreground/background color;
- brush ID и размер;
- opacity;
- blend mode;
- fill tolerance;
- contiguous flag;
- dithering pattern/strength;
- symmetry axes;
- sampling mode;
- target layer/Cel;
- clipping behavior.

Не создавать десятки отдельных MCP-команд для каждой комбинации параметров. Использовать понятные команды с валидируемыми параметрами.

---

# 9. Selection и Transform

Профессиональная работа с выделениями — обязательная часть редактора.

## 9.1. Типы выделения

- Rectangle;
- Ellipse;
- Lasso/Freehand;
- Polygonal Lasso;
- Magic Wand;
- Color Range/Select Similar Color;
- Select All;
- Invert Selection;
- Deselect;
- Grow/Shrink Selection;
- Feathering — только если это совместимо с пиксельной логикой и не нарушает crisp edges.

## 9.2. Операции

- Move Selection;
- Move Pixels;
- Copy/Cut/Paste;
- Duplicate Region;
- Flip Horizontal/Vertical;
- Rotate 90°/180°/270°;
- Free Transform;
- Nearest-neighbor Scale;
- Crop to Selection;
- Clear Selection;
- Fill/Stroke Selection.

GUI и MCP должны различать перемещение рамки выделения и перемещение самих пикселей.

---

# 10. Слои и Cel Timeline

## 10.1. Слои

Поддержать:

- create/delete/rename;
- reorder;
- duplicate;
- visibility;
- lock/unlock;
- opacity;
- blend modes;
- groups/nesting;
- merge down/merge visible;
- reference layers;
- background layer;
- layer metadata.

## 10.2. Cel operations

- create empty Cel;
- duplicate Cel;
- move Cel;
- copy Cel to another frame/layer;
- clear Cel;
- delete Cel;
- link Cel;
- unlink Cel;
- change Cel position;
- inspect Cel;
- merge/copy Cel content where appropriate.

## 10.3. Timeline UI

- строки слоёв;
- столбцы кадров;
- визуализация наличия Cel;
- отображение Linked Cels;
- выделение одного или нескольких Cel;
- drag-and-drop перемещение;
- zoom Timeline;
- скроллинг;
- контекстные операции;
- frame duration editing.

---

# 11. Анимация

## 11.1. Функции

- create/delete/duplicate/reorder frames;
- set frame duration;
- FPS preview;
- play/pause/stop;
- loop;
- reverse;
- ping-pong;
- playback range;
- animation tags;
- tag direction/repeat settings;
- onion skin;
- onion skin previous/next frame count;
- onion skin opacity/tint;
- copy/paste Cel;
- multi-frame Cel edits;
- frame range operations;
- animation preview at configured scale/background.

## 11.2. Animation Tags

Tag содержит имя, start/end frame, playback direction и согласованные repeat/loop options. Диапазон проверяется при изменении порядка/удалении кадров.

## 11.3. Onion Skin

Настройки Onion Skin должны быть доступны как в GUI, так и через документированные MCP-команды/Resources, если Claude должен анализировать движение. Режим просмотра не должен менять pixel data.

## 11.4. Animation Quality Checks

Доступны детерминированные метрики:

- frame bounds;
- пустые кадры;
- разрывы/скачки bounds;
- смещение pivot/anchor;
- число изменившихся пикселей между кадрами;
- длительность и длина анимации;
- использование разных палитр;
- потенциальные frame duplicates.

Метрики — подсказки, не окончательный художественный вердикт.

---

# 12. Цветовая система и палитры

## 12.1. Color Modes

Поддержать:

- RGBA;
- Indexed Color;
- Grayscale.

Документ использует один определённый color mode, если выбранный формат/проект не предусматривает отдельный режим для внешнего reference content.

## 12.2. Палитры

- создание и удаление палитры;
- добавление/удаление/перестановка цветов;
- именование цветов;
- выбор foreground/background;
- swap colors;
- color history;
- palette import/export;
- palette remapping;
- применение палитры к документу;
- palette quantization;
- поиск неиспользуемых цветов;
- цветовые ramp-группы как дополнительная организация.

## 12.3. Цветовые операции

- HEX/RGB/HSL/HSV picker;
- opacity/alpha controls;
- replace color;
- color matching;
- grayscale conversion;
- palette conversion;
- color profile metadata;
- безопасное преобразование между режимами с preview и подтверждением потенциально необратимых изменений.

Не обещать полноценное управление профессиональными ICC-профилями до тех пор, пока оно не реализовано и не проверено.

---

# 13. Tilesets, Tilemap, Slices и игровые ассеты

## 13.1. Tilesets

- создание tileset;
- размер тайла;
- уникальные tile IDs;
- просмотр и редактирование тайлов;
- повторное использование одного тайла в разных местах;
- добавление/удаление/перемещение тайла;
- поиск одинаковых тайлов;
- импорт tileset image;
- экспорт tileset.

## 13.2. Tilemap Layer

Tilemap — специальный тип слоя, где ячейки сетки ссылаются на tile ID. Не хранить tilemap как обычный RGBA Cel, если это лишает документ структуры повторно используемых тайлов.

Поддержать:

- grid dimensions;
- cell-to-tile mapping;
- empty cell;
- tile flip/rotation flags, если применимо;
- selection и batch tile placement;
- preview;
- seam validation;
- export map data и tileset image.

## 13.3. Slices и anchors

- именованные области спрайта;
- pivot point;
- bounds;
- nine-slice margins;
- экспорт метаданных slices;
- перемещение и редактирование slices.

## 13.4. Sprite Sheet

Экспорт должен поддерживать:

- packing strategy;
- padding;
- extrusion/edge bleed — при необходимости;
- spacing/gap;
- rows/columns;
- frame order;
- trim transparent bounds;
- consistent frame cell size;
- pivot/slice metadata;
- JSON metadata;
- deterministic output при одинаковых параметрах.

---

# 14. Формат проекта и совместимость

## 14.1. Собственный `.yopix`

`.yopix` — версионируемый ZIP-контейнер. Структура должна быть документирована и валидироваться.

Предлагаемая логическая структура:

```text
character.yopix
├── project.json
├── document.json
├── frames/
│   ├── frame_000/
│   │   ├── cel_*.rgba
│   │   └── cel_*.idx
│   └── frame_001/
├── palettes/
│   └── default.json
├── tilesets/
├── references/
└── thumbnail.png
```

Это пример организации, а не неизменяемая файловая схема. Финальная структура выбирается после разработки формата и фиксируется в `docs` backend-проекта.

Требования:

- format version;
- migrations;
- stable IDs;
- explicit color modes;
- binary pixel data вместо огромных JSON-массивов;
- metadata integrity;
- thumbnail;
- safe archive parsing;
- path traversal protection;
- zip bomb protection;
- limits on entry count, expanded size and compression ratio;
- atomic save/replace;
- corrupted file must not overwrite a valid project.

## 14.2. Импорт и экспорт

Первая версия:

- PNG import/export;
- GIF export;
- PNG sequence;
- Sprite Sheet + JSON;
- `.yopix` open/save.

Следующие этапы:

- GIF import;
- BMP/TGA import/export, если востребовано;
- palette formats;
- tileset/tilemap interchange;
- `.ase` / `.aseprite` import;
- `.ase` / `.aseprite` export при подтверждённой совместимости.

Совместимость Aseprite — цель, но нельзя заявлять её до прохождения набора файловых тестов: layers, cels, linked cels, frames, tags, palettes, slices, tilesets, color modes и metadata.

---

# 15. MCP: главный контракт взаимодействия с Claude

MCP — не дополнительная функция продукта. Это один из основных интерфейсов YoPix.

## 15.1. Feature Parity

Для каждой существенной операции Core должен существовать способ вызова через MCP.

Минимум:

- всякая команда изменения изображения;
- все операции со слоями и Cel;
- операции с кадрами и анимацией;
- палитры и color modes;
- selection/transform;
- tilemap/tileset;
- импорт/экспорт;
- inspect и preview;
- undo/redo;
- batch execution.

Для каждой команды в таблице возможностей указывать:

- доступна в GUI;
- доступна в Core;
- доступна через HTTP API;
- доступна через MCP;
- покрыта тестами.

## 15.2. Общие правила MCP Tools

- Использовать официальный Rust SDK `rmcp`.
- Использовать Streamable HTTP.
- Не реализовывать MCP протокол самостоятельно.
- Tools должны иметь точные JSON Schema.
- Имена инструментов и аргументы должны быть стабильными и документированными.
- Все изменяющие команды принимают `project_id`/`document_id` и `expected_version` или эквивалентный механизм защиты от конфликтов.
- Не полагаться на скрытый «активный документ» как единственный контекст: вызов должен явно указывать документ, если это позволяет схема.
- Ответ содержит ясный статус, revision, изменения и полезную диагностическую информацию.
- Ошибки возвращаются структурированно, без утечки внутренних путей, токенов или stack traces.
- Мутирующие операции должны поддерживать idempotency key там, где повтор запроса способен создать дубликаты.
- Ограничивать размер входных данных, число операций и время выполнения.

## 15.3. Группы MCP Tools

Ниже — целевой каталог. Не обязательно реализовывать всё в первом этапе. Не создавать несколько инструментов, которые отличаются только одним малозначительным параметром; использовать строгие параметры у общих команд.

### A. Projects / Documents

- `list_projects`
- `create_project`
- `open_project`
- `close_project`
- `get_project_info`
- `rename_project`
- `delete_project`
- `save_project`
- `duplicate_project`
- `get_document_info`
- `set_document_metadata`
- `create_canvas`
- `resize_canvas`
- `crop_canvas`
- `clear_canvas`

### B. Drawing / Pixel Operations

- `draw_pixel`
- `draw_pixel_map`
- `draw_bitmap`
- `draw_line`
- `draw_path`
- `draw_rectangle`
- `draw_ellipse`
- `draw_polygon`
- `stamp_brush`
- `fill_area`
- `replace_color`
- `apply_dithering`
- `apply_gradient`
- `apply_outline`
- `apply_symmetry`
- `apply_pixel_perfect`
- `apply_pixel_patch`
- `apply_batch`

### C. Selection / Transform

- `create_selection`
- `modify_selection`
- `invert_selection`
- `clear_selection`
- `copy_selection`
- `cut_selection`
- `paste_selection`
- `move_selection`
- `transform_selection`
- `fill_selection`
- `stroke_selection`

### D. Layers / Cel

- `list_layers`
- `create_layer`
- `delete_layer`
- `duplicate_layer`
- `rename_layer`
- `move_layer`
- `set_layer_visibility`
- `set_layer_lock`
- `set_layer_opacity`
- `set_layer_blend_mode`
- `create_layer_group`
- `merge_layers`
- `list_cels`
- `create_cel`
- `delete_cel`
- `duplicate_cel`
- `move_cel`
- `link_cel`
- `unlink_cel`
- `inspect_cel`

### E. Animation

- `list_frames`
- `create_frame`
- `duplicate_frame`
- `delete_frame`
- `reorder_frames`
- `set_frame_duration`
- `list_animation_tags`
- `create_animation_tag`
- `update_animation_tag`
- `delete_animation_tag`
- `get_animation_info`
- `inspect_animation`

### F. Palette / Color

- `get_palette`
- `set_palette`
- `add_palette_color`
- `remove_palette_color`
- `reorder_palette_color`
- `rename_palette_color`
- `convert_color_mode`
- `remap_palette`
- `inspect_palette`
- `analyze_color_usage`

### G. Tilesets / Tilemaps / Slices

- `list_tilesets`
- `create_tileset`
- `update_tileset`
- `add_tile`
- `remove_tile`
- `inspect_tile`
- `create_tilemap_layer`
- `set_tilemap_cells`
- `get_tilemap_data`
- `create_slice`
- `update_slice`
- `delete_slice`

### H. Inspection / Preview

- `get_canvas_preview`
- `get_region_preview`
- `get_animation_preview`
- `inspect_canvas`
- `inspect_layer`
- `inspect_sprite`
- `inspect_pixel_region`
- `inspect_transparency`
- `get_document_diff`

### I. Import / Export / History

- `import_image`
- `import_sprite_sheet`
- `export_png`
- `export_gif`
- `export_png_sequence`
- `export_spritesheet`
- `export_tilemap`
- `export_project`
- `undo`
- `redo`
- `get_history_info`

Итоговый набор имён может быть оптимизирован после проверки возможностей `rmcp` и практических тестов с Claude Code, но покрытие операций должно сохраниться.

## 15.4. Pixel data transfer

Нужно минимум четыре способа передачи пиксельных данных:

1. **RGBA buffer:** base64-encoded byte buffer, width, height, stride и declared color format.
2. **Indexed buffer:** palette ID + byte buffer индексов, прозрачный индекс и dimensions.
3. **Pixel rows / compact map:** строки или упакованные индексы цветов для небольших спрайтов.
4. **Pixel patches:** список прямоугольных областей с новыми pixel buffers.

Для больших блоков предусмотреть chunked upload с временным upload ID, проверкой размеров, checksum и финализацией. Не передавать огромные изображения сотнями тысяч отдельных JSON-значений.

### Валидация буферов

- `width` и `height` положительные и в пределах лимитов;
- stride не меньше минимального размера строки;
- вычисление `width * height * bytes_per_pixel` не переполняет тип;
- длина декодированных данных соответствует объявленным параметрам;
- индексы Indexed Color существуют в палитре;
- формат цвета объявлен явно;
- payload size ограничен;
- некорректный буфер отклоняется целиком.

## 15.5. `apply_batch` — центральный инструмент AI-рисования

`apply_batch` должен принимать список типизированных команд Core, а не произвольный JavaScript или shell-код.

Пример логической формы:

```json
{
  "document_id": "doc-id",
  "expected_version": 18,
  "transaction_id": "optional-idempotency-key",
  "operations": [
    { "type": "create_layer", "name": "Hair" },
    { "type": "draw_bitmap", "layer_id": "layer-id", "x": 20, "y": 12, "width": 18, "height": 24, "format": "indexed", "data": "..." },
    { "type": "draw_line", "layer_id": "layer-id", "x1": 2, "y1": 3, "x2": 20, "y2": 18, "color": "#FFFFFF" }
  ],
  "atomic": true
}
```

Это иллюстрация контракта, не окончательная JSON Schema.

Требования:

- dry-run/validation mode;
- лимит числа операций;
- лимит суммарного размера пиксельных данных;
- лимит времени выполнения;
- атомарное выполнение по умолчанию;
- rollback при ошибке;
- один понятный history entry для транзакции либо согласованная группировка;
- возврат revision до/после;
- перечень применённых операций;
- диагностическая ошибка с индексом неудачной операции;
- отсутствие частично применённого документа при atomic failure.

## 15.6. Image Preview в MCP

`get_canvas_preview` и `get_region_preview` должны возвращать:

- Image Content, чтобы MCP-клиент мог показать изображение модели;
- краткую текстовую сводку: размер, color mode, frame/layer context, revision;
- параметры crop/scale;
- при необходимости отдельный preview в масштабе 1x и enlarged nearest-neighbor.

Не ограничиваться URL или путём к файлу. Claude должен иметь возможность непосредственно увидеть изображение в ответе MCP.

Для крупных проектов предусмотреть уменьшенный preview и отдельный увеличенный region preview, чтобы не передавать без необходимости огромные изображения.

## 15.7. MCP Resources

Предусмотреть ресурсы с URI-схемами, например:

- `yopix://docs/tool-catalog`
- `yopix://docs/pixel-data-formats`
- `yopix://docs/document-model`
- `yopix://projects/{project_id}/info`
- `yopix://documents/{document_id}/layers`
- `yopix://documents/{document_id}/frames`
- `yopix://documents/{document_id}/palette`
- `yopix://documents/{document_id}/metadata`

Ресурсы должны быть read-only представлениями. Модификация выполняется Tools.

## 15.8. MCP Prompts

Предусмотреть полезные шаблоны:

- `create_pixel_character`
- `create_pixel_portrait`
- `create_item_sprite`
- `create_walk_animation`
- `create_idle_animation`
- `create_attack_animation`
- `create_tileset`
- `prepare_game_spritesheet`
- `optimize_sprite_palette`
- `inspect_sprite_quality`
- `refine_pixel_art`

Prompts помогают Claude выполнять работу, но не заменяют реальные инструменты и не должны фиксировать один художественный стиль.

---

# 16. Claude Art Workflow — как Claude должен создавать рисунок

В репозитории должна быть инструкция для Claude Code, например `.claude/skills/yopix-art/SKILL.md`. Она должна ссылаться на актуальную документацию MCP и не дублировать весь технический контракт.

## 16.1. Общий цикл

1. Прочитать задачу и определить итоговый тип ресурса.
2. Уточнить размеры, ракурс и требования, если они отсутствуют и существенно влияют на результат. Если пользователь уже дал всё необходимое, не задавать лишних вопросов.
3. Создать/открыть проект и документ.
4. Определить цветовой режим и палитру.
5. Спланировать композицию и логические слои.
6. Нарисовать крупные формы и силуэт.
7. Добавить основные цвета и тени.
8. Проработать лицо/детали/материалы.
9. Получить preview всего изображения.
10. Получить enlarged region previews важных частей.
11. Проверить результат визуально и инструментами inspect.
12. Исправить проблемы через локальные patches или batch operations.
13. Проверить финальное изображение в масштабе 1x и enlarged view.
14. Сохранить `.yopix`.
15. Экспортировать запрошенные игровые форматы.
16. Отчитаться: какие файлы созданы, размеры, число кадров, слоёв, палитра и ограничения.

## 16.2. Правила качества

Claude должен:

- начинать с читаемого силуэта;
- не перегружать маленький спрайт мелкими деталями;
- использовать контролируемую палитру;
- следить за группировкой пикселей и направлением контуров;
- избегать случайных одиночных пикселей;
- проверять контраст объекта и фона;
- сохранять единое освещение;
- следить за стабильностью пропорций между кадрами;
- проверять pivot/anchor для анимации;
- не объявлять работу завершённой, пока не получен и не проверен Preview.

## 16.3. Пример сценария

Пользователь просит создать аниме-персонажа: девушка с белыми волосами в два хвостика, карими глазами и жёлтой рубашке, сидит за барной стойкой; видна верхняя часть тела.

Claude должен сам определить разумный размер холста, например 160×160 или 192×192, если пользователь не указал размер, создать слои для фона, стойки, тела, одежды, лица и волос, нарисовать спрайт пиксельными данными и проверить его по Preview.

Размер холста, количество слоёв и палитра — параметры конкретного задания, а не глобальные ограничения YoPix.

## 16.4. Честная оценка результата

MCP обеспечивает инструменты и визуальную обратную связь, но не гарантирует профессиональный художественный результат автоматически. Качество зависит от возможностей модели, сложности задачи, разрешения, количества итераций и чёткости задания.

YoPix должен максимально облегчить работу модели, но не должен заявлять автоматическую художественную безошибочность.

---

# 17. GUI и рабочее пространство

## 17.1. Основная компоновка

- верхнее меню;
- панель инструментов;
- центральный canvas;
- панель слоёв и Cel/Timeline;
- палитра и color picker;
- preview;
- свойства активного инструмента;
- статусная строка (zoom, coordinates, document state).

## 17.2. Панели

- панели можно показывать/скрывать;
- панели можно перемещать и менять размеры;
- поддержать dock/undock в пределах разумной сложности;
- пользовательская раскладка сохраняется;
- предусмотрены Reset Workspace и несколько workspace presets.

## 17.3. Canvas interaction

- zoom к курсору;
- pan;
- center canvas;
- fit to screen;
- pixel grid;
- transparency checkerboard;
- rulers/guides — по этапам;
- snapping;
- selection overlay;
- shape preview;
- nearest-neighbor scaling;
- отсутствие blur при целочисленных zoom levels.

## 17.4. Документы

- несколько открытых документов;
- вкладки;
- несохранённые изменения;
- автосохранение;
- восстановление сессии;
- recent projects;
- предупреждение при закрытии несохранённого документа.

## 17.5. Ввод и доступность

- мышь и клавиатура;
- touch/stylus, если браузер поддерживает Pointer Events;
- давление пера — если доступно через Pointer Events;
- настраиваемые shortcuts;
- контекстные меню;
- command palette;
- tooltips;
- понятное отображение shortcut hints.

## 17.6. Адаптивность

Desktop — основной режим профессионального редактирования. Планшет должен поддерживать рисование и важные панели. Мобильный телефон — базовое редактирование, просмотр, выбор цветов, zoom/pan и простые инструменты; не обещать полный desktop UX на маленьком экране.

## 17.7. Локализация

Минимум English и русский. Тексты UI должны находиться в локализационных словарях, не быть разбросаны по обработчикам. Язык по умолчанию определяется браузером; при отсутствии перевода используется English. Ручное переключение сохраняется.

---

# 18. Canvas Renderer и Preview

Renderer отображает документ, но не является источником истины.

Требования:

- Canvas 2D;
- nearest-neighbor;
- `imageSmoothingEnabled = false`;
- шахматная прозрачность;
- корректный alpha compositing;
- dirty-region redraw, когда это оправдано;
- отсутствие полного пересчёта без необходимости;
- отдельные overlays для grid, selection, guides и cursor;
- preview не должен изменять документ;
- поддержка больших холстов без избыточного копирования буферов.

Preview в MCP должен использовать ту же composition logic, что и GUI. Не создавать отдельный, упрощённый compositing pipeline только для AI.

---

# 19. HTTP API и синхронизация GUI/MCP

## 19.1. API

Использовать версионированный API, например `/api/v1/`. Точные endpoints определить в implementation design, но разделить:

- auth/session;
- projects;
- documents;
- commands/batches;
- previews;
- import/export;
- health/diagnostics.

## 19.2. Versioning и concurrency

Каждый документ имеет monotonically increasing revision.

Изменяющая команда указывает ожидаемую revision. Если документ изменился после получения клиентом последней версии, операция отклоняется с конфликтом и текущей revision. Нельзя молча перезаписывать более новые изменения.

Batch operation должна быть атомарной по умолчанию.

## 19.3. Обновление GUI после MCP

Изменения от MCP должны становиться видимыми в GUI без ручного перезагрузки страницы.

Использовать WebSocket или иной подходящий механизм уведомлений. Уведомление содержит document ID, новую revision и краткое описание затронутых областей. Источником истины остаётся Core/document state, а не payload уведомления.

## 19.4. Live editing conflicts

Если человек и Claude одновременно редактируют один документ:

- обнаруживать конфликт revision;
- показывать пользователю понятное сообщение;
- не терять данные;
- предоставлять перечень изменений/возможность обновить документ;
- не пытаться сливать конфликтующие pixel buffers автоматически без определённых правил.

---

# 20. Сохранение, autosave и восстановление

- `.yopix` сохраняется атомарно через временный файл и rename;
- autosave не должен перезаписывать исправный документ испорченными данными;
- recovery snapshot создаётся по настроенному интервалу/событию;
- хранится ограниченное число версий recovery;
- при старте проверяются незавершённые сессии;
- пользователь может восстановить последнюю корректную копию;
- ошибки хранения явно отображаются;
- сохранение проекта и экспорт — разные операции.

---

# 21. Storage и организация данных сервера

В MVP использовать файловое хранение на постоянном Docker Volume. Не добавлять отдельную БД без реальной необходимости.

Пример:

```text
/data/
├── projects/
├── previews/
├── exports/
├── uploads/
├── autosave/
├── recovery/
└── backups/          # только если это не дублирует внешний backup location
```

Требования:

- Storage abstraction отделяет Core/application logic от конкретной файловой системы;
- пути формируются сервером, не берутся напрямую из пользовательского ввода;
- владельцы и project IDs проверяются на сервере;
- запись атомарна;
- при нехватке места возвращается явная ошибка;
- временные файлы имеют TTL и очищаются безопасно;
- проекты не доступны через произвольный static file path.

S3/R2-compatible storage может быть добавлен позднее через адаптер, но не обязателен для MVP.

---

# 22. Безопасность

## 22.1. Модель доступа MVP

Первая версия — закрытый личный сервис владельца репозитория, а не публичный SaaS.

Для первого удалённого подключения можно использовать высокоэнтропийный bearer token, хранящийся в `server/.env` и в защищённой конфигурации MCP-клиента. Токен нельзя коммитить в Git или показывать в логах.

Это прикладной токенный режим закрытой установки. Не заявлять, что он является полной реализацией MCP OAuth Authorization, если OAuth discovery и соответствующие flow не реализованы.

Если YoPix станет multi-user или будет доступен внешним пользователям, добавить совместимую с актуальной спецификацией MCP Authorization реализацию OAuth 2.1, audience/resource validation, PKCE где требуется, token expiry, refresh/revocation и scopes.

## 22.2. Обязательные меры

- HTTPS через существующий Caddy;
- проверка `Origin` для MCP Streamable HTTP и browser endpoints;
- CORS allowlist;
- bearer token comparison constant-time;
- rate limits;
- request body limits;
- pixel buffer and batch limits;
- archive validation;
- path traversal protection;
- zip bomb protection;
- strict JSON schema validation;
- timeouts;
- safe error messages;
- no shell/code execution from MCP;
- no Docker socket mount;
- non-root container;
- minimal capabilities;
- no privileged mode;
- resource limits;
- secrets only in `.env`/secret store;
- no credentials in logs;
- project ownership checks.

## 22.3. Ограничения операций

Лимиты canvas size, total pixels, Cel count, layer count, frame count, upload size, archive expanded size, batch operation count и export duration должны быть configurable. Значения MVP подбираются по реальному тестированию на целевом VPS и документируются.

Не выбирать экстремальные лимиты только потому, что типы данных их допускают.

---

# 23. Производительность

- не копировать большие pixel buffers без необходимости;
- использовать dirty rectangles/regions;
- группировать команды;
- избегать сетевого вызова на каждый пиксель;
- использовать `draw_bitmap`, `draw_pixel_map`, patches и batch;
- memory-aware Undo/Redo;
- ограничивать историю;
- тяжёлые exports не должны блокировать async runtime;
- использовать background/blocking worker для CPU-heavy tasks;
- preview уменьшать только при необходимости, сохраняя enlarged region preview;
- измерять реальные задержки GUI и MCP.

## 23.1. Performance targets

Задать и измерять целевые показатели после первого профилирования на тестовых проектах:

- интерактивное рисование без заметной задержки на типовых холстах;
- batch-редактирование существенно быстрее эквивалентных одиночных MCP-вызовов;
- Preview на типовом проекте возвращается в пределах согласованного latency budget;
- экспорт большого GIF/Sprite Sheet имеет предсказуемое время и лимиты памяти.

Не придумывать benchmark results. Все показатели фиксировать с конкретной конфигурацией машины и размеров документа.

---

# 24. Тестирование и критерии качества

## 24.1. Core unit tests

Обязательны для:

- pixel indexing;
- RGBA/Indexed/Grayscale conversions;
- line/shape rasterization;
- flood fill;
- alpha compositing;
- selection masks;
- transforms;
- palette remapping;
- Cel linking/unlinking;
- timeline frame operations;
- tilemap operations;
- serialization/migrations;
- history/undo/redo;
- batch atomicity;
- version conflict handling.

## 24.2. Native/WASM parity tests

Одинаковые входные данные должны давать одинаковый результат Core в native и WASM сборках для поддерживаемых операций. Добавлять golden tests на pixel buffers.

## 24.3. API/MCP integration tests

Проверять:

- MCP initialize/capabilities;
- tools/list и tools/call;
- Resources и Prompts;
- Streamable HTTP;
- auth;
- Origin validation;
- preview Image Content;
- batch limits;
- invalid inputs;
- revision conflicts;
- large payload limits;
- GUI notifications after MCP mutations.

## 24.4. GUI tests

Проверять:

- загрузку приложения;
- рисование основных инструментов;
- zoom/pan;
- layer/Timeline interactions;
- save/open;
- import/export;
- responsive layout;
- отсутствие ошибок в browser console.

## 24.5. Repository-wide tests

Перед публикацией и при изменении общих файлов:

```bash
node .github/map.mjs
node .github/check-site.mjs
```

Дополнительно запускать Rust tests/build/lints для YoPix и тех сервисов, на которые могло повлиять изменение.

Не считать проверку YoPix достаточной, если изменены общие `sw.js`, `Caddyfile`, Compose или build scripts.

## 24.6. Art Quality Acceptance Suite

Создать набор тестовых художественных задач. Он нужен не для оценки «таланта» модели в вакууме, а для проверки того, что MCP-инструментарий позволяет Claude выполнить полный цикл.

Минимальные задачи:

1. Один небольшой предмет с прозрачным фоном.
2. Персонаж bust portrait с несколькими слоями.
3. Персонаж в полном росте.
4. Idle animation.
5. Walk animation.
6. Небольшой seamless tileset.
7. Sprite Sheet с JSON metadata.
8. Редактирование существующего спрайта с сохранением незатронутых областей.

Для каждой задачи сохранять:

- исходное задание;
- MCP calls / operation count без секретных данных;
- итоговый `.yopix`;
- Preview;
- экспорт;
- список найденных и исправленных проблем;
- подтверждение ручной визуальной проверки.

Инструментарий считается достаточным для AI workflow, если Claude может создать, увидеть, исправить и сохранить все типы тестовых ресурсов без прямого доступа к файловой системе сервера и без обхода MCP.

---

# 25. Поэтапный план реализации

Этапы — порядок разработки, а не календарные сроки. Каждый этап заканчивается рабочим результатом и тестами.

## Этап 0. Repository Audit & Design

- повторно проверить репозиторий и правила;
- определить точные файлы интеграции;
- проверить текущие версии Rust/Axum/Tokio в репозитории;
- проверить актуальный `rmcp` и Streamable HTTP;
- утвердить структуру документа и `.yopix`;
- подготовить MCP tool contract;
- определить минимальную схему auth;
- составить impact map.

**Выход:** architecture decision record и согласованная карта файлов. Не создавать пустой каркас из десятков модулей.

## Этап 1. Core Foundation — P0

- Document, Frame, Layer, Cel;
- pixel storage RGBA;
- Indexed Color foundation;
- commands;
- composition;
- validation;
- versioning;
- transactional batch;
- undo/redo;
- unit tests.

**Критерий:** Core корректно создаёт документ, рисует и композитит слои, откатывает команды, сохраняет инварианты.

## Этап 2. WASM + Canvas GUI Foundation — P0/P1

- сборка shared Core в WASM;
- Canvas Renderer;
- zoom/pan;
- grid/transparency;
- базовые панели;
- input handling;
- GUI command adapter;
- синхронизация с backend.

**Критерий:** ручное редактирование использует общий Core и остаётся отзывчивым.

## Этап 3. Drawing Tools — P1

- Pencil, Eraser, Eyedropper;
- line/rectangle/ellipse/polygon;
- bucket fill;
- selection basics;
- copy/paste;
- palette;
- Undo/Redo UI.

**Критерий:** можно создать и отредактировать простой спрайт вручную.

## Этап 4. Layers, Cel & Animation — P1

- полноценная Cel grid;
- layer operations;
- linked cels;
- Timeline;
- frames;
- durations;
- tags;
- playback;
- Onion Skin.

**Критерий:** можно создать многослойную анимацию и корректно отредактировать любой Cel.

## Этап 5. Project Format & Export — P1

- `.yopix` save/load;
- PNG import/export;
- GIF export;
- PNG sequence;
- Sprite Sheet;
- JSON metadata;
- autosave/recovery.

**Критерий:** проект сохраняется, закрывается, снова открывается без потери структуры.

## Этап 6. Rust HTTP API + Storage — P1

- Axum server;
- API v1;
- persistent volume;
- atomic writes;
- version checks;
- health endpoint;
- auth MVP;
- Origin/CORS validation.

**Критерий:** GUI может работать с документами через защищённый backend.

## Этап 7. MCP Complete Editing Foundation — P1

Сначала реализовать наиболее важное:

- projects/documents;
- draw_pixel_map/draw_bitmap;
- draw_pixel/draw_line/draw shapes;
- apply_pixel_patch;
- apply_batch;
- layers/Cel;
- frames;
- palette;
- preview/image content;
- inspect;
- undo/redo;
- export.

Затем расширять полный каталог по мере появления соответствующего Core functionality.

**Критерий:** Claude способен создать законченный многослойный спрайт через MCP, получить Preview, исправить его и экспортировать.

## Этап 8. Professional Editing — P2

- advanced selection/transform;
- custom brushes;
- symmetry;
- dithering;
- gradients;
- pixel perfect;
- blend modes;
- groups;
- color modes;
- extended palette tools.

## Этап 9. Game Art Tools — P2/P3

- Tilesets;
- Tilemap Layers;
- Slices;
- Pivot Points;
- Nine-Slice;
- advanced sprite sheet packing;
- game-engine metadata presets.

## Этап 10. Remote MCP & Deployment — P1/P2

- `rmcp` Streamable HTTP;
- reverse proxy route;
- bearer token auth MVP;
- resource limits;
- Docker security;
- backup/restore;
- integration tests;
- documentation and Claude Code setup.

## Этап 11. Compatibility & Automation — P3/P4

- Aseprite `.ase/.aseprite` import;
- export if feasible;
- CLI/headless workflows;
- more Resources/Prompts;
- optional scripting;
- import format expansion.

---

# 26. Критерии MVP

MVP считается готовым не тогда, когда интерфейс выглядит законченным, а когда работает полный end-to-end сценарий.

## 26.1. GUI

- браузерный редактор открывается по `/yopix/`;
- создание и открытие проекта;
- холст и прозрачность;
- базовые инструменты рисования;
- слои;
- кадры и простой Timeline;
- Undo/Redo;
- сохранение `.yopix`;
- экспорт PNG;
- отсутствие декоративных неработающих кнопок.

## 26.2. MCP

- Claude Code подключается к удалённому YoPix MCP;
- создаёт проект и документ;
- создаёт палитру и слои;
- рисует пиксельную карту/bitmap;
- выполняет batch;
- получает Preview как изображение;
- анализирует и исправляет результат;
- создаёт хотя бы простую анимацию;
- сохраняет `.yopix` и экспортирует PNG.

## 26.3. Интеграция

- Rust backend слушает порт `8122` внутри контейнера;
- сервис подключён к существующему Compose;
- Caddy проксирует `/yopix/*`;
- frontend опубликован в рамках текущего Pages сайта;
- `sw.js` учитывает новые файлы;
- `backup.sh` копирует YoPix data;
- backup можно восстановить;
- другие игры продолжают работать.

---

# 27. Не входит в первую версию

- публичная регистрация;
- биллинг;
- SaaS multi-tenant control panel;
- PostgreSQL/Redis/MinIO как обязательная инфраструктура;
- Kubernetes и микросервисная архитектура;
- совместное realtime-редактирование нескольких людей;
- CRDT;
- marketplace плагинов;
- встроенная генеративная модель изображений;
- обязательный внешний AI API;
- native desktop application;
- полное совпадение каждого меню и поведения Aseprite в MVP.

---

# 28. Требования к качеству реализации

1. Не начинать масштабную реализацию без аудита существующего кода.
2. Не менять общий интерфейс Minoyo Games без необходимости.
3. Следовать корневым `CLAUDE.md` и `ARCHITECTURE.md`.
4. Сохранять разделение pure Core / adapters / UI.
5. Документировать экспортируемые Rust/JS interfaces.
6. Использовать типизированные структуры и строгую валидацию.
7. Не скрывать ошибки пустыми обработчиками.
8. Не создавать фиктивную функциональность.
9. Не создавать избыточные абстракции и ненужные зависимости.
10. Не допускать различий в логике GUI и MCP.
11. Добавлять тесты вместе с функциональностью.
12. Обновлять README и документы при изменении контрактов.
13. Проверять все затронутые игры и серверы.
14. Не считать этап завершённым, пока его acceptance criteria не пройдены.
15. Не сообщать о готовности функции, если она только описана, но не реализована.

---

# 29. Инструкция для первого запуска Claude Code

Скопируй этот документ в корень `MoJoF/minoyo-games` под именем `YOPIX_SPEC.md` или положи в другую согласованную документацию репозитория. Затем передай Claude Code следующий запрос.

```text
Прочитай YOPIX_SPEC.md полностью.

YoPix должен быть реализован внутри текущего репозитория MoJoF/minoyo-games.
Не создавай отдельный репозиторий и не создавай параллельную инфраструктуру.

На первом шаге НЕ начинай реализацию функциональности.

1. Изучи CLAUDE.md и ARCHITECTURE.md.
2. Изучи существующую структуру клиентских приложений и Rust-серверов.
3. Изучи server/docker-compose.yml, server/Caddyfile, server/.env.example,
   server/update.sh, server/backup.sh.
4. Изучи sw.js, .github/map.mjs, .github/check-site.mjs и CI workflows.
5. Сверь текущие файлы с YOPIX_SPEC.md.
6. Определи точные точки интеграции и возможные конфликты.
7. Подготовь минимальный архитектурный план: файлы, модули, контракты,
   сборка WASM, API, MCP, storage, auth и тесты.
8. Отдельно проверь, что MCP Tools и GUI будут вызывать один Rust Core,
   а не две независимые реализации рисования.
9. Проверь актуальный официальный rmcp SDK и актуальную MCP Streamable HTTP
   спецификацию. Не копируй устаревшие примеры API.
10. Представь план по этапам с критериями готовности и перечнем файлов,
    которые будут добавлены/изменены.

Не создавай пустые папки и заглушки.
Не меняй существующие игры и общий серверный стек без необходимости.
Не добавляй PostgreSQL, Redis, MinIO, отдельный Compose или отдельный VPS.
Rust backend обязан слушать внутренний порт 8122.
Внешнее подключение должно идти через существующий Caddy.

После аудита дождись отдельной команды на реализацию Этапа 0/1.
```

---

# 30. Источники технической сверки

Ссылки приведены для повторной проверки при реализации. Версии спецификаций и SDK могут меняться; перед написанием кода проверять актуальные документы.

## Minoyo Games

- Репозиторий: https://github.com/MoJoF/minoyo-games
- Общие правила: `CLAUDE.md`
- Архитектура: `ARCHITECTURE.md`
- Серверная инфраструктура: `server/README.md`

## MCP

- MCP Specification — Streamable HTTP: https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http
- MCP Specification — Authorization: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization
- Official Rust SDK (`rmcp`): https://github.com/modelcontextprotocol/rust-sdk

## Pixel Art / Aseprite functional reference

- Sprite/document model: https://aseprite.org/docs/sprite/
- Layers: https://aseprite.org/docs/layers
- Tilemap: https://aseprite.org/docs/tilemap/
- Files and `.aseprite`: https://aseprite.org/docs/files/

Эти материалы используются как ориентир по возможностям и формату рабочих процессов. Не копировать чужую реализацию или интерфейс буквально.

---

# Итоговая формулировка продукта

**YoPix — профессиональный браузерный Pixel Art Editor внутри репозитория Minoyo Games.**

У него один общий графический Core на Rust, используемый сервером и браузером через WebAssembly. Человек работает через GUI. Claude Code работает через MCP и получает доступ к тем же операциям: создаёт документы, рисует целые bitmap-области, редактирует пиксели, управляет слоями и Cel, создаёт анимации, анализирует Preview, исправляет ошибки и экспортирует игровые ресурсы.

Rust backend работает внутри существующей инфраструктуры Minoyo Games на порту `8122`, публикуется через существующий Caddy, а браузерный редактор размещается в существующем Cloudflare Pages. Проекты хранятся на постоянном Docker Volume и попадают в действующую систему резервного копирования.

**Главная цель: Claude должен иметь практически полный функциональный доступ к YoPix через MCP, а человек — видеть и продолжать редактировать тот же самый результат в GUI.**
