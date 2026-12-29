#!/bin/sh
# Резервная копия снимков магазинов Supermarket, предложений посетителей и рисунков YoPix: архив тома раз в сутки (cron), хранится 7 дней.
#   sh server/backup.sh
# Восстановление: остановить game, распаковать архив в том supermarket-paradise_game-data, запустить.
set -eu
DIR=/opt/backups/supermarket-paradise
mkdir -p "$DIR"
docker run --rm -v supermarket-paradise_game-data:/data:ro -v "$DIR":/backup alpine \
  tar czf "/backup/shops-$(date +%Y-%m-%d).tar.gz" -C /data .
docker run --rm -v supermarket-paradise_ideas-data:/data:ro -v "$DIR":/backup alpine \
  tar czf "/backup/ideas-$(date +%Y-%m-%d).tar.gz" -C /data .
docker run --rm -v supermarket-paradise_yopix-data:/data:ro -v "$DIR":/backup alpine \
  tar czf "/backup/yopix-$(date +%Y-%m-%d).tar.gz" -C /data .
find "$DIR" -name 'yopix-*.tar.gz' -mtime +6 -delete
find "$DIR" -name 'ideas-*.tar.gz' -mtime +6 -delete
find "$DIR" -name 'shops-*.tar.gz' -mtime +6 -delete
echo "$(date '+%F %T') копия: $(ls -1 "$DIR" | wc -l) архивов в $DIR"
