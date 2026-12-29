# Сервер YoPix (Rust). Порт 8122 наружу не открыт: перед ним Caddy.
FROM rust:1-slim-bookworm AS build
WORKDIR /app

# Сначала только зависимости: пока Cargo.toml и Cargo.lock не менялись,
# Docker берёт этот слой из кэша, и пересборка занимает секунды.
COPY Cargo.toml Cargo.lock ./
COPY core/Cargo.toml core/
COPY files/Cargo.toml files/
COPY wasm/Cargo.toml wasm/
COPY cli/Cargo.toml cli/
RUN mkdir -p /data src core/src files/src wasm/src cli/src && echo "fn main() {}" > src/main.rs && cp src/main.rs cli/src/ \
    && touch src/lib.rs core/src/lib.rs files/src/lib.rs wasm/src/lib.rs \
    && cargo build --release --locked -p yopix-server

COPY core/src core/src
COPY files/src files/src
COPY docs docs
COPY src src
# touch: у скопированных файлов старая дата, и без него cargo оставил бы заглушки
RUN find src core/src files/src docs -type f -exec touch {} + && cargo build --release --locked -p yopix-server

# Запуск: минимальный образ без shell и пакетного менеджера
FROM gcr.io/distroless/cc-debian12
COPY --from=build /app/target/release/yopix-server /yopix-server
# Рисунки в томе /data: переживают пересборку и перезапуск.
COPY --from=build --chown=1000:1000 /data /data
VOLUME /data
USER 1000:1000
ENV PORT=8122 DATA_DIR=/data
EXPOSE 8122
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/yopix-server", "--health"]
ENTRYPOINT ["/yopix-server"]
