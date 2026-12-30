# Сервер Supermarket Paradise (Rust). Клиент — на Cloudflare Pages. Порт 8081 наружу не открыт: перед ним Caddy.
FROM rust:1-slim-bookworm AS build
WORKDIR /app

# Реестр crates.io и папка target хранятся в кэше BuildKit между сборками: cargo компилирует
# только изменившееся, а не все зависимости заново, даже если Docker потерял слои образа.
COPY Cargo.toml Cargo.lock ./
COPY src ./src
# touch: у скопированных файлов старая дата, и без него cargo мог бы взять из кэша прежнюю сборку.
# Готовый файл копируем из кэша в образ: сама папка target в слой не попадает.
RUN --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
    --mount=type=cache,id=supermarket-target,target=/app/target \
    mkdir -p /data \
    && find src -type f -exec touch {} + \
    && cargo build --release --locked \
    && cp target/release/supermarket-server /supermarket-server

# Запуск: минимальный образ без shell и пакетного менеджера
FROM gcr.io/distroless/cc-debian12
COPY --from=build /supermarket-server /supermarket-server
# Снимки магазинов — в томе /data: переживают пересборку и перезапуск. Владелец — 1000, как у прежних томов.
COPY --from=build --chown=1000:1000 /data /data
VOLUME /data
USER 1000:1000
ENV PORT=8081 DATA_DIR=/data
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/supermarket-server", "--health"]
# SIGTERM (docker stop) — снимки всех комнат; игроки возвращаются сами.
ENTRYPOINT ["/supermarket-server"]
