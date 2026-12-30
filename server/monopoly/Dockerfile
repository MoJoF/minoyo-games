# Сборка сервера сетевой игры «Монополия» (Rust). Фронт — index.html на Cloudflare Pages.
# Порт 8084: 8081 — Supermarket, 8082 — Арканоид, 8083 — Capture. Наружу — только через Caddy.
FROM rust:1-slim-bookworm AS build
WORKDIR /app

# Реестр crates.io и папка target хранятся в кэше BuildKit между сборками: cargo компилирует
# только изменившееся, а не все зависимости заново, даже если Docker потерял слои образа.
COPY Cargo.toml Cargo.lock ./
COPY src ./src
# touch: у скопированных файлов старая дата, и без него cargo мог бы взять из кэша прежнюю сборку.
# Готовый файл копируем из кэша в образ: сама папка target в слой не попадает.
RUN --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
    --mount=type=cache,id=monopoly-target,target=/app/target \
    find src -type f -exec touch {} + \
    && cargo build --release --locked \
    && cp target/release/monopoly-server /monopoly-server

# Запуск: минимальный образ без shell и пакетного менеджера
FROM gcr.io/distroless/cc-debian12
COPY --from=build /monopoly-server /monopoly-server
ENV PORT=8084
EXPOSE 8084
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/monopoly-server", "--health"]
ENTRYPOINT ["/monopoly-server"]
