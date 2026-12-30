# Сборка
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
    && rm -rf src target/release/deps/capture_server* target/release/capture-server*

COPY src ./src
# touch: у скопированного файла старая дата, и без него cargo оставил бы заглушку
RUN touch src/main.rs && cargo build --release --locked

# Запуск: минимальный образ без shell и пакетного менеджера, не от root
FROM gcr.io/distroless/cc-debian12:nonroot
COPY --from=build /app/target/release/capture-server /capture-server
ENV PORT=8083
EXPOSE 8083
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/capture-server", "--health"]
ENTRYPOINT ["/capture-server"]
