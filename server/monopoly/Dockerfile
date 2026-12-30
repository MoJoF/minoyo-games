# Сборка сервера сетевой игры «Монополия» (Rust). Фронт — index.html на Cloudflare Pages.
# Порт 8084: 8081 — Supermarket, 8082 — Арканоид, 8083 — Capture. Наружу — только через Caddy.
FROM rust:1-slim-bookworm AS build
WORKDIR /app

# Сначала только зависимости: пока Cargo.toml/Cargo.lock не менялись,
# Docker берёт этот слой из кэша, и пересборка занимает секунды.
COPY Cargo.toml Cargo.lock ./
# Общая часть серверов: папка server/shared, её передают docker-compose.yml и server-images.yml
COPY --from=shared Cargo.toml /shared/
COPY --from=shared src /shared/src
RUN mkdir src && echo "fn main() {}" > src/main.rs \
    && cargo build --release --locked \
    && rm -rf src target/release/deps/monopoly_server* target/release/monopoly-server*

COPY src ./src
# touch: у скопированного файла старая дата, и без него cargo оставил бы заглушку
RUN touch src/main.rs && cargo build --release --locked

# Запуск: минимальный образ без shell и пакетного менеджера
FROM gcr.io/distroless/cc-debian12
COPY --from=build /app/target/release/monopoly-server /monopoly-server
ENV PORT=8084
EXPOSE 8084
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/monopoly-server", "--health"]
ENTRYPOINT ["/monopoly-server"]
