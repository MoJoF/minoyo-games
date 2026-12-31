#!/bin/sh
# Проверка backup.sh без docker: подставная команда выполняет то же самое над обычными папками.
#   sh server/tests/backup.test.sh
set -eu
script=$(cd "$(dirname "$0")/.." && pwd)/backup.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export TMP_ROOT="$tmp" BACKUP_DIR="$tmp/backup" BACKUP_ENV_FILE="$tmp/env"
unset BACKUP_R2_KEY_ID BACKUP_R2_SECRET BACKUP_R2_ENDPOINT BACKUP_R2_BUCKET
mkdir -p "$tmp/bin" "$BACKUP_DIR"
for volume in game-data ideas-data yopix-data; do mkdir "$tmp/$volume"; echo "$volume" > "$tmp/$volume/file"; done
cat > "$tmp/bin/docker" <<'STUB'
#!/bin/sh
# Вызовы rclone только записываются; отказ R2 изображает файл bad-key или bad-upload.
case " $* " in *' rclone/rclone '*)
  command=$(echo "$*" | sed 's/.* rclone\/rclone //')
  echo "$command" >> "$TMP_ROOT/cloud"
  case $command in
    lsf*) [ ! -f "$TMP_ROOT/bad-key" ] ;;
    copy*) [ ! -f "$TMP_ROOT/bad-upload" ] ;;
  esac
  exit ;;
esac
for last; do :; done
volume=$(echo "$*" | sed 's/.*supermarket-paradise_\([a-z-]*\):.*/\1/')
[ ! -f "$TMP_ROOT/broken-$volume" ] || { file=$(echo "$last" | sed 's/tar czf \([^ ]*\) .*/\1/'); echo half > "$BACKUP_DIR/${file#/backup/}"; exit 1; }
sh -c "$(echo "$last" | sed "s#/backup/#$BACKUP_DIR/#g; s#-C /data#-C $TMP_ROOT/$volume#")"
STUB
chmod +x "$tmp/bin/docker"
PATH="$tmp/bin:$PATH"
fail() { echo "ОШИБКА: $1" >&2; ls -la "$BACKUP_DIR" >&2; exit 1; }
today=$(date +%Y-%m-%d)
for name in shops ideas yopix; do touch -d '10 days ago' "$BACKUP_DIR/$name-2020-01-01.tar.gz"; done

touch "$tmp/broken-ideas-data"
if sh "$script" > "$tmp/out" 2>&1; then fail 'о сбое не сообщено'; fi
grep -q 'копия ideas не сделана' "$tmp/out" || fail 'не сказано, какая копия не вышла'
[ -f "$BACKUP_DIR/ideas-2020-01-01.tar.gz" ] || fail 'старая копия удалена, хотя новой нет'
[ ! -e "$BACKUP_DIR/ideas-$today.tar.gz" ] && [ ! -e "$BACKUP_DIR/ideas-$today.tar.gz.new" ] || fail 'осталась половина архива'
[ ! -e "$BACKUP_DIR/shops-2020-01-01.tar.gz" ] && [ -f "$BACKUP_DIR/yopix-$today.tar.gz" ] || fail 'сбой одной копии помешал остальным'

rm "$tmp/broken-ideas-data"
sh "$script" > "$tmp/out" 2>&1 || fail 'исправная копия не вышла'
mkdir "$tmp/restored"
tar xzf "$BACKUP_DIR/ideas-$today.tar.gz" -C "$tmp/restored"
[ "$(cat "$tmp/restored/file")" = ideas-data ] || fail 'из архива достались не те данные'
# Облако: без ключей молчит, с ошибкой в них или с отказом R2 — сообщает, с верными — отправляет.
[ ! -e "$tmp/cloud" ] || fail 'без ключей было обращение в облако'
hex=0123456789abcdef0123456789abcdef
echo "BACKUP_R2_KEY_ID=$hex" > "$tmp/env"
if sh "$script" > "$tmp/out" 2>&1; then fail 'неполные настройки приняты'; fi
grep -q 'BACKUP_R2_SECRET BACKUP_R2_ENDPOINT BACKUP_R2_BUCKET' "$tmp/out" || fail 'не сказано, что не заполнено'
[ ! -e "$tmp/cloud" ] || fail 'с неверными настройками было обращение в облако'

printf 'BACKUP_R2_KEY_ID="%s"\r\nBACKUP_R2_SECRET=%s%s\nBACKUP_R2_ENDPOINT=https://%s.r2.cloudflarestorage.com/\nBACKUP_R2_BUCKET=my-backup\n' $hex $hex $hex $hex > "$tmp/env"
sh "$script" > "$tmp/out" 2>&1 || fail 'с верными ключами не отправилось'
grep -q '^copy /backup r2:my-backup/minoyo ' "$tmp/cloud" || fail 'архивы не отправлены'
[ "$(grep -c '^delete ' "$tmp/cloud")" = 3 ] || fail 'старое в облаке не убрано'
! grep -q "$hex" "$tmp/out" "$tmp/cloud" || fail 'ключ попал в журнал или в командную строку'

for bad in bad-key bad-upload; do
  rm -f "$tmp/cloud"; touch "$tmp/$bad"
  if sh "$script" > "$tmp/out" 2>&1; then fail "$bad: о сбое не сообщено"; fi
  ! grep -q '^delete ' "$tmp/cloud" || fail "$bad: в облаке удалено старое"
  [ -f "$BACKUP_DIR/ideas-$today.tar.gz" ] || fail "$bad: пропала копия на сервере"
  rm "$tmp/$bad"
done
echo 'backup.sh: всё в порядке'
