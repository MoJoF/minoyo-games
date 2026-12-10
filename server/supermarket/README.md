# Supermarket Paradise — игровой сервер

Только серверный код: WebSocket-сервер (`server/`) и общая симуляция игры, которую он запускает
(`client/src/` — 44 файла, ровно те, что сервер загружает). Клиент лежит в `supermarket/` в корне
репозитория и выкладывается на Cloudflare Pages.

`client/src/` — копия файлов из `supermarket/client/src/`. Если там меняется игровая логика,
которую использует сервер, эти файлы нужно обновить, иначе сервер и клиент разойдутся.

Запускается вместе с остальными серверами из `server/docker-compose.yml` (см. `server/README.md`).

## Разработка

    npm ci
    npm start -- --port 8081 --data ./server/data
