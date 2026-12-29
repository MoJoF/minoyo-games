# Сборка
FROM rust:1-slim-bookworm AS build
WORKDIR /app

# Сначала только зависимости: пока Cargo.toml/Cargo.lock не менялись,
# Docker берёт этот слой из кэша, и пересборка занимает секунды.
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs \
    && cargo build --release --locked \
    && rm -rf src target/release/deps/flood_server* target/release/flood-server*

COPY src ./src
# touch: у скопированного файла старая дата, и без него cargo оставил бы заглушку
RUN touch src/main.rs && cargo build --release --locked

# Запуск: минимальный образ без shell и пакетного менеджера
FROM gcr.io/distroless/cc-debian12
COPY --from=build /app/target/release/flood-server /flood-server
ENV PORT=8089
EXPOSE 8089
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/flood-server", "--health"]
ENTRYPOINT ["/flood-server"]
