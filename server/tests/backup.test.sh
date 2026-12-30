#!/bin/sh
# Проверка backup.sh без docker: подставная команда выполняет то же самое над обычными папками.
#   sh server/tests/backup.test.sh
set -eu
script=$(cd "$(dirname "$0")/.." && pwd)/backup.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export TMP_ROOT="$tmp" BACKUP_DIR="$tmp/backup"
mkdir -p "$tmp/bin" "$BACKUP_DIR"
for volume in game-data ideas-data yopix-data; do mkdir "$tmp/$volume"; echo "$volume" > "$tmp/$volume/file"; done
cat > "$tmp/bin/docker" <<'STUB'
#!/bin/sh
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
echo 'backup.sh: всё в порядке'
