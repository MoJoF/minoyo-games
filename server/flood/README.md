# Сервер игры «Потоп» по сети

Небольшой сервер на Rust (tokio + axum). Держит комнаты на двоих с кодами приглашения и пересылает
сообщения между игроками. Игру считают браузеры, поэтому базы данных не нужно.

Запускается вместе с остальными серверами из `server/docker-compose.yml`
(см. `server/README.md`) за Caddy: `wss://market.aurora-friend.store/flood/ws`.
Адрес в игре — `flood/js/net.js`, константа `DEFAULT`.

```sh
cargo run      # ws://localhost:8089/ws
cargo test
```

Игра, открытая с `localhost`, сама подключается к `ws://localhost:8089/ws`.
Другой сервер: `…/flood/?server=wss://host/flood/ws`.

Настройки: `PORT` (8089), `BIND`, `TLS_CERT` и `TLS_KEY`, `ALLOWED_ORIGINS`, `RUST_LOG`.
Протокол описан в начале `src/main.rs`, что лежит внутри сообщений — в `flood/js/main.js`.
