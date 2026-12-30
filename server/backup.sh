#!/bin/sh
# Резервная копия снимков магазинов Supermarket, предложений посетителей и рисунков YoPix: архив тома раз в сутки (cron), хранится 7 дней.
#   sh server/backup.sh
# Восстановление: остановить game, распаковать архив в том supermarket-paradise_game-data, запустить.
set -eu
DIR=${BACKUP_DIR:-/opt/backups/supermarket-paradise}
mkdir -p "$DIR"

# Архив пишется рядом под временным именем и занимает своё место, только когда целиком прочитался.
# Прежние копии удаляются после этого: испорченная новая не вытеснит целую старую.
failed=
for name in shops:game-data ideas:ideas-data yopix:yopix-data; do
  volume=supermarket-paradise_${name#*:}
  name=${name%%:*}
  file=$name-$(date +%Y-%m-%d).tar.gz
  if docker run --rm -v "$volume":/data:ro -v "$DIR":/backup alpine \
    sh -c "tar czf /backup/$file.new -C /data . && tar tzf /backup/$file.new > /dev/null && mv /backup/$file.new /backup/$file"; then
    find "$DIR" -name "$name-*.tar.gz" -mtime +6 -delete
  else
    rm -f "$DIR/$file.new"
    echo "$(date '+%F %T') ОШИБКА: копия $name не сделана, прежние копии оставлены" >&2
    failed=1
  fi
done
echo "$(date '+%F %T') копия: $(find "$DIR" -type f | wc -l) архивов в $DIR"
[ -z "$failed" ]
