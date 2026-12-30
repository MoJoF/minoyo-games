# Монополия — сервер сетевой игры

WebSocket-сервер комнат по коду для игры «Монополия — города мира» (index.html).
Хост (создатель комнаты) ведёт партию: он присылает снимок состояния, сервер рассылает
его остальным, а намерения игроков (бросок, ответ в окне, постройка) отправляет обратно
хосту. Сервер не считает правила — только состав комнаты, места игроков и маршруты.

Сервер написан на Rust (axum + tokio), WebSocket и health-эндпоинт живут на одном порту.

## Сборка и запуск (локально)

```sh
cd server/monopoly
cargo run --release                        # ws://localhost:8084
cargo run --release -- --port 9000         # другой порт
cargo run --release -- --origins "https://site.dev,*.site.dev,http://localhost:*"
```

Порт задаётся флагом `--port` (по умолчанию 8084) или переменной окружения `PORT`.
Список разрешённых сайтов — флагом `--origins` или переменной `MONOPOLY_ORIGINS`
(через запятую; см. ниже). Проверка: `curl http://localhost:8084/` →
`monopoly-server ok: rooms 0, connections 0`.

Игра подключается сама: по умолчанию — к боевому адресу
`wss://market.aurora-friend.store/monopoly/ws` (через Caddy), где бы ни лежал фронт.
Другой адрес (например, локальный `ws://localhost:8084`) задаётся параметром
страницы `?server=wss://...` или `localStorage.monopolyServer`.

## Тесты

```sh
cd server/monopoly
cargo test
```

Интеграционные тесты поднимают сервер на свободном порту и проходят весь путь
`create → join → start → state → intent → disconnect`, подбор игры и правила Origin/имён.

## Протокол (JSON, поле `t`)

Клиент → сервер: `hello {v}`, `create {name}`, `join {code,name}`, `leave`,
`rename {name}` (сменить своё имя в комнате, в том числе посреди партии),
`start {names}` (хост), `reset` (хост), `state {s}` (хост), `intent {k,v}` (игрок),
`match {name}` (подбор игры), `unmatch` (выйти из очереди подбора), `ping`.

Сервер → клиент: `welcome {id,v}`, `opened {code,seat}`, `joined {code,seat}`,
`fail {reason}` (`no-room`, `full`, `bad-name`, `name-taken`), `roster {players,started,count}`,
`started {names,count}`, `state {s}`, `intent {from,k,v}` (хосту), `closed {reason}`, `pong`.

Намерения `intent.k`: `action` (бросок и ходы), `modal` (ответ в модальном окне),
`build` (постройка), `sell` (продажа), `mort` (залог), `unmort` (выкуп из залога),
`trade` (обмен).

Места (seat): хост — 0, остальные — по порядку входа (до 6). Вернувшийся игрок
занимает своё место по имени (после `rename` — по новому), поэтому сменить имя на уже
занятое в комнате нельзя. Если хост вышел — комната закрывается (`closed`).
Игроки сверх числа партии — наблюдатели (`spectator` в `roster`), им можно смотреть,
но нельзя слать `intent`. Подбор игры (`match`) собирает комнату из желающих:
когда в очереди набирается двое (до 6), создаётся комната, первый в очереди — хост.

## Проверка в браузере

Открыть `index.html`, нажать «Сетевая игра» → «Создать комнату» — появится код.
На другом устройстве (или в другом окне) «Войти по коду», ввести код и имя.
Когда все в комнате — хост жмёт «Начать игру».

## Деплой

Сервис описан в `../docker-compose.yml` (порт наружу не открывается, шифрует Caddy),
маршрут — блок `handle_path /monopoly/*` в `../Caddyfile`:

```
wss://<домен>/monopoly/ws  →  monopoly:8084/ws
```

Оригины сайтов — переменная `MONOPOLY_ORIGINS` в `../.env`
(например `https://minoyo-games.pages.dev,*.minoyo-games.pages.dev,http://localhost:*`):
`*.домен` — домен и все поддомены (предпросмотры веток Cloudflare Pages),
`http://localhost:*` — любой порт для локальной проверки. Подключения без заголовка
Origin (не браузер) пропускаются всегда. Чужой Origin — подключение закрывается с кодом 4403.

```sh
sh update.sh   # образ должен быть уже собран в GitHub Actions
docker compose logs -f monopoly
```
