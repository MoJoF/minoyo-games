#!/bin/sh
# Резервная копия снимков магазинов Supermarket, предложений посетителей и рисунков YoPix: архив тома раз в сутки (cron), хранится 7 дней.
#   sh server/backup.sh
# Если в server/.env заданы BACKUP_R2_*, архивы после этого уходят и в Cloudflare R2 (там хранятся 30 дней).
# Восстановление: остановить game, распаковать архив в том supermarket-paradise_game-data, запустить.
set -eu
DIR=${BACKUP_DIR:-/opt/backups/supermarket-paradise}
mkdir -p "$DIR"

# Архив пишется рядом под временным именем и занимает своё место, только когда целиком прочитался.
# Прежние копии удаляются после этого: испорченная новая не вытеснит целую старую.
failed=
made=
for name in shops:game-data ideas:ideas-data yopix:yopix-data; do
  volume=supermarket-paradise_${name#*:}
  name=${name%%:*}
  file=$name-$(date +%Y-%m-%d).tar.gz
  if docker run --rm -v "$volume":/data:ro -v "$DIR":/backup alpine \
    sh -c "tar czf /backup/$file.new -C /data . && tar tzf /backup/$file.new > /dev/null && mv /backup/$file.new /backup/$file"; then
    find "$DIR" -name "$name-*.tar.gz" -mtime +6 -delete
    made="$made $name"
  else
    rm -f "$DIR/$file.new"
    echo "$(date '+%F %T') ОШИБКА: копия $name не сделана, прежние копии оставлены" >&2
    failed=1
  fi
done
echo "$(date '+%F %T') копия: $(find "$DIR" -type f | wc -l) архивов в $DIR"

# ---------- копия в облаке (Cloudflare R2) ----------
# Ключи берутся из окружения, а если там пусто (cron) — из server/.env. Сам файл не выполняется.
ENV_FILE=${BACKUP_ENV_FILE:-$(dirname "$0")/.env}
setting() {
  eval "value=\${$1:-}"
  if [ -z "$value" ] && [ -f "$ENV_FILE" ]; then
    value=$(sed -n "s/^$1=//p" "$ENV_FILE" | tail -n1 | tr -d "\r\"' ")
  fi
  printf '%s' "$value"
}
log() { echo "$(date '+%F %T') $*"; }
matches() { printf '%s' "$1" | grep -Eqx "$2"; }

# Значения уходят в контейнер через окружение: в списке процессов ключей не видно.
r2() {
  docker run --rm -v "$DIR":/backup:ro \
    -e RCLONE_CONFIG_R2_TYPE -e RCLONE_CONFIG_R2_PROVIDER -e RCLONE_CONFIG_R2_NO_CHECK_BUCKET \
    -e RCLONE_CONFIG_R2_ACCESS_KEY_ID -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY -e RCLONE_CONFIG_R2_ENDPOINT \
    rclone/rclone "$@" --retries 2 --contimeout 20s --log-level ERROR
}

# Ничего не задано — облако не нужно. Задано с ошибкой или R2 не принял ключ — это сбой, о нём сообщаем.
cloud() {
  key=$(setting BACKUP_R2_KEY_ID)
  secret=$(setting BACKUP_R2_SECRET)
  endpoint=$(setting BACKUP_R2_ENDPOINT)
  endpoint=${endpoint%/}
  bucket=$(setting BACKUP_R2_BUCKET)
  [ -n "$key$secret$endpoint$bucket" ] || return 0

  wrong=
  matches "$key" '[0-9a-f]{32}' || wrong="$wrong BACKUP_R2_KEY_ID"
  matches "$secret" '[0-9a-f]{64}' || wrong="$wrong BACKUP_R2_SECRET"
  matches "$endpoint" 'https://[0-9a-f]{32}(\.eu|\.fedramp)?\.r2\.cloudflarestorage\.com' || wrong="$wrong BACKUP_R2_ENDPOINT"
  matches "$bucket" '[a-z0-9][a-z0-9-]{1,61}[a-z0-9]' || wrong="$wrong BACKUP_R2_BUCKET"
  if [ -n "$wrong" ]; then
    log "ОШИБКА: в облако не отправлено, пусто или неверно записано:$wrong" >&2
    return 1
  fi

  export RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_PROVIDER=Cloudflare RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
  export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$key" RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$secret" RCLONE_CONFIG_R2_ENDPOINT="$endpoint"
  if ! r2 lsf "r2:$bucket" --max-depth 1 > /dev/null; then
    log 'ОШИБКА: в облако не отправлено, R2 не принял ключ или нет такого бакета (причина выше)' >&2
    return 1
  fi
  # copy, а не sync: пропавшее на сервере в облаке остаётся. Не ушло сегодня — уйдёт в следующий раз.
  if ! r2 copy /backup "r2:$bucket/minoyo" --include '*.tar.gz'; then
    log 'ОШИБКА: архивы не загрузились в облако' >&2
    return 1
  fi
  # Старое убираем только у тех копий, которые сегодня вышли.
  for name in $made; do
    r2 delete "r2:$bucket/minoyo" --include "$name-*.tar.gz" --min-age 30d || {
      log "ОШИБКА: старые копии $name в облаке не удалены" >&2
      return 1
    }
  done
  log "копия в облаке: бакет $bucket"
}
cloud || failed=1
[ -z "$failed" ]
