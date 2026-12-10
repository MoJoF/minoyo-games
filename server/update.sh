#!/bin/sh
# Обновление серверов на VPS: sh server/update.sh [коммит]
#   без аргумента — последняя версия ветки main с GitHub;
#   с коммитом — откат на эту версию (например, sh server/update.sh ab51399). Вернуться к main — без аргумента.
# Снимки магазинов лежат в томе и не теряются; при остановке сервер сам сохраняет комнаты.
set -eu
cd "$(dirname "$0")"
git fetch --quiet origin
if [ "${1:-}" != "" ]; then
  git checkout --quiet --detach "$1"
else
  git checkout --quiet main
  git pull --quiet --ff-only origin main
fi
echo "Версия: $(git log --oneline -1)"
docker compose up -d --build
docker image prune -f > /dev/null
docker compose ps
