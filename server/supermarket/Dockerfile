# Сервер Supermarket Paradise (Rust). Клиент — на Cloudflare Pages. Порт 8081 наружу не открыт: перед ним Caddy.
FROM rust:1-slim-bookworm AS build
WORKDIR /app

# Сначала только зависимости: пока Cargo.toml/Cargo.lock не менялись,
# Docker берёт этот слой из кэша, и пересборка занимает секунды.
COPY Cargo.toml Cargo.lock ./
RUN mkdir -p src /data && touch src/lib.rs && echo "fn main() {}" > src/main.rs \
    && cargo build --release --locked \
    && rm -rf src target/release/deps/*supermarket_server* target/release/*supermarket*

COPY src ./src
# touch: у скопированных файлов старая дата, и без него cargo оставил бы заглушки
RUN touch src/lib.rs src/main.rs && cargo build --release --locked

# Запуск: минимальный образ без shell и пакетного менеджера
FROM gcr.io/distroless/cc-debian12
COPY --from=build /app/target/release/supermarket-server /supermarket-server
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
