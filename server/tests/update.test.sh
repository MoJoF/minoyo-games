#!/bin/sh
# Проверка update.sh без VPS: настоящий git во временной папке, вместо docker — подставная команда.
#   sh server/tests/update.test.sh
set -eu
source=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_CONFIG_GLOBAL="$tmp/gitconfig" GIT_CONFIG_NOSYSTEM=1 LOG="$tmp/docker.log"
git config --global user.name test
git config --global user.email test@example.com
git config --global init.defaultBranch main

mkdir "$tmp/bin"
cat > "$tmp/bin/docker" <<'STUB'
#!/bin/sh
echo "$*" >> "$LOG"
case "$*" in
  'compose config'*) ! grep -q BROKEN docker-compose.yml ;;
  *'caddy validate'*) ! grep -q BROKEN Caddyfile || { echo 'Error: BROKEN' >&2; exit 1; } ;;
  *'cat /etc/caddy/Caddyfile') echo old ;;
esac
STUB
chmod +x "$tmp/bin/docker"
PATH="$tmp/bin:$PATH"

git init -q "$tmp/origin"
cd "$tmp/origin"
mkdir -p server/game
cp "$source/update.sh" "$source/image-tag.sh" server/
echo 'FROM scratch' > server/game/Dockerfile
echo ok > server/Caddyfile
echo ok > server/docker-compose.yml
echo .env > .gitignore
git add . && git commit -qm 'первая'
git clone -q "$tmp/origin" "$tmp/vps"
printf 'IDEAS_ADMIN_PASSWORD=x\nYOPIX_TOKEN=x\n' > "$tmp/vps/server/.env"

fail() { echo "ОШИБКА: $1" >&2; cat "$tmp/out" "$LOG" >&2; exit 1; }
update() { : > "$LOG"; sh "$tmp/vps/server/update.sh" "$@" > "$tmp/out" 2>&1 < /dev/null; }
commit() { git add . && git commit -qm "$1"; }
version() { git -C "$tmp/vps" rev-parse HEAD; }

echo 'ok 2' > server/Caddyfile; commit 'исправные настройки'
update || fail 'исправная версия не применилась'
grep -q 'compose up' "$LOG" || fail 'Caddy не получил новые настройки'
grep -q 'restart caddy' "$LOG" || fail 'Caddy не получил новые настройки'
good=$(version)

for file in Caddyfile docker-compose.yml; do
  # Вместе с настройками меняется и сам update.sh: версия для возврата не должна потеряться при его перезапуске.
  echo BROKEN > "server/$file"; echo "# $file" >> server/update.sh; commit "ошибка в $file"
  if update; then fail "$file с ошибкой применился"; fi
  if grep -qE 'compose (up|pull|restart)' "$LOG"; then fail "$file с ошибкой: контейнеры тронуты"; fi
  [ "$(version)" = "$good" ] || fail "$file с ошибкой: папка не вернулась на прежнюю версию"
  echo 'ok 3' > "server/$file"; commit "починка $file"
  update || fail "после починки $file обновление не прошло"
  [ "$(version)" = "$(git rev-parse HEAD)" ] || fail 'не последняя версия'
  good=$(version)
done

update "$(git rev-parse HEAD~1)" && fail 'откат на версию с ошибкой применился'
[ "$(version)" = "$good" ] || fail 'после неудачного отката версия другая'
echo 'update.sh: всё в порядке'
