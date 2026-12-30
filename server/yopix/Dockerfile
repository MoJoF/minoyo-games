# Сервер YoPix (Rust). Порт 8122 наружу не открыт: перед ним Caddy.
FROM rust:1-slim-bookworm AS build
WORKDIR /app

# Реестр crates.io и папка target хранятся в кэше BuildKit между сборками: cargo компилирует
# только изменившееся, а не все зависимости заново, даже если Docker потерял слои образа.
COPY Cargo.toml Cargo.lock ./
COPY core/Cargo.toml core/
COPY files/Cargo.toml files/
COPY wasm/Cargo.toml wasm/
COPY cli/Cargo.toml cli/
COPY core/src core/src
COPY files/src files/src
COPY docs docs
COPY src src
# wasm и cli серверу не нужны, но cargo требует файлы всех членов workspace: хватает заглушек.
# touch: у скопированных файлов старая дата, и без него cargo мог бы взять из кэша прежнюю сборку.
# Готовый файл копируем из кэша в образ: сама папка target в слой не попадает.
RUN --mount=type=cache,id=cargo-registry,target=/usr/local/cargo/registry \
    --mount=type=cache,id=yopix-target,target=/app/target \
    mkdir -p /data wasm/src cli/src && touch wasm/src/lib.rs && echo "fn main() {}" > cli/src/main.rs \
    && find src core/src files/src docs -type f -exec touch {} + \
    && cargo build --release --locked -p yopix-server \
    && cp target/release/yopix-server /yopix-server

# Запуск: минимальный образ без shell и пакетного менеджера
FROM gcr.io/distroless/cc-debian12
COPY --from=build /yopix-server /yopix-server
# Рисунки в томе /data: переживают пересборку и перезапуск.
COPY --from=build --chown=1000:1000 /data /data
VOLUME /data
USER 1000:1000
ENV PORT=8122 DATA_DIR=/data
EXPOSE 8122
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/yopix-server", "--health"]
ENTRYPOINT ["/yopix-server"]
