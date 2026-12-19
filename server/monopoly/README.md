# Монополия — сервер сетевой игры

WebSocket-сервер комнат по коду для игры «Монополия — города мира» (index.html).
Хост (создатель комнаты) ведёт партию: он присылает снимок состояния, сервер рассылает
его остальным, а намерения игроков (бросок, ответ в окне, постройка) отправляет обратно
хосту. Сервер не считает правила — только состав комнаты, места игроков и маршруты.

## Запуск (локально)

```sh
cd server/monopoly
npm install
npm start                 # ws://localhost:8084
npm start -- --port 9000  # другой порт
```

Проверка: `curl http://localhost:8084/` → `monopoly-server ok: rooms 0, connections 0`.

Игра подключается сама: по умолчанию — к боевому адресу
`wss://market.aurora-friend.store/monopoly/ws` (через Caddy), где бы ни лежал фронт.
Другой адрес (например, локальный `ws://localhost:8084`) задаётся параметром
страницы `?server=wss://...` или `localStorage.monopolyServer`.

## Протокол (JSON, поле `t`)

Клиент → сервер: `hello {v}`, `create {name}`, `match {name}` (подбор игры), `unmatch`,
`join {code,name}`, `leave`, `start {names}` (хост), `reset` (хост), `state {s}` (хост),
`intent {k,v}` (action/modal/build/sell/mort/unmort/trade), `ping`.

Сервер → клиент: `welcome {id}`, `opened {code,seat}`, `joined {code,seat}`,
`fail {reason}` (`no-room`, `full`, `bad-name`), `roster {players,started,count}`,
`started {names,count}`, `state {s}`, `intent {from,k,v}` (хосту), `closed {reason}`, `pong`.

Места (seat): хост — 0, остальные — по порядку входа (до 6). Вернувшийся игрок
занимает своё место по имени. Если хост вышел — комната закрывается (`closed`).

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
`http://localhost:*` — любой порт для локальной проверки.

```sh
docker compose up -d --build monopoly
docker compose logs -f monopoly
```
