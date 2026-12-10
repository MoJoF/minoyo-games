#!/bin/sh
# Резервная копия снимков магазинов Supermarket: архив тома раз в сутки (cron), хранится 7 дней.
#   sh server/backup.sh
# Восстановление: остановить game, распаковать архив в том supermarket-paradise_game-data, запустить.
set -eu
DIR=/opt/backups/supermarket-paradise
mkdir -p "$DIR"
docker run --rm -v supermarket-paradise_game-data:/data:ro -v "$DIR":/backup alpine \
  tar czf "/backup/shops-$(date +%Y-%m-%d).tar.gz" -C /data .
find "$DIR" -name 'shops-*.tar.gz' -mtime +6 -delete
echo "$(date '+%F %T') копия: $(ls -1 "$DIR" | wc -l) архивов в $DIR"
