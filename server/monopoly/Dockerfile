# Сервер сетевой игры «Монополия» (Node.js + ws). Клиент — index.html на Cloudflare Pages.
# Порт 8084: 8081 — Supermarket, 8082 — Арканоид, 8083 — Capture. Наружу порт не открыт — шифрует Caddy.
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server/*.mjs ./server/

USER node

EXPOSE 8084
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8084/ > /dev/null || exit 1

CMD ["node", "server/index.mjs", "--port", "8084"]
