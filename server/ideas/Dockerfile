# Сервер раздела «Предложения» (Rust). Порт 8086 наружу не открыт: перед ним Caddy.
FROM rust:1-slim-bookworm AS build
WORKDIR /app

# Сначала только зависимости: пока Cargo.toml/Cargo.lock не менялись,
# Docker берёт этот слой из кэша, и пересборка занимает секунды.
COPY Cargo.toml Cargo.lock ./
RUN mkdir -p src /data && echo "fn main() {}" > src/main.rs \
    && cargo build --release --locked \
    && rm -rf src target/release/deps/ideas_server* target/release/ideas-server*

COPY src ./src
# touch: у скопированного файла старая дата, и без него cargo оставил бы заглушку
RUN touch src/main.rs && cargo build --release --locked

# Запуск: минимальный образ без shell и пакетного менеджера
FROM gcr.io/distroless/cc-debian12
COPY --from=build /app/target/release/ideas-server /ideas-server
# Предложения — в томе /data: переживают пересборку и перезапуск.
COPY --from=build --chown=1000:1000 /data /data
VOLUME /data
USER 1000:1000
ENV PORT=8086 DATA_DIR=/data
EXPOSE 8086
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/ideas-server", "--health"]
ENTRYPOINT ["/ideas-server"]
