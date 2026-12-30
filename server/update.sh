#!/bin/sh
# Обновление серверов на VPS: sh server/update.sh [коммит]
#   без аргумента — последняя версия ветки main с GitHub;
#   с коммитом — откат на эту версию (например, sh server/update.sh ab51399). Вернуться к main — без аргумента.
# Снимки магазинов лежат в томе и не теряются; при остановке сервер сам сохраняет комнаты.
# Пересобираются только изменившиеся серверы, остальные игры продолжают работать.
# Изменённый Caddyfile применяется сам, других команд вводить не нужно.
set -eu
cd "$(dirname "$0")"
before=$(cksum < update.sh)
git fetch --quiet origin
if [ "${1:-}" != "" ]; then
  git checkout --quiet --detach "$1"
else
  git checkout --quiet main
  git pull --quiet --ff-only origin main
fi
# Обновился сам скрипт — дальше работает его новая версия, второй раз запускать не нужно.
if [ "$(cksum < update.sh)" != "$before" ]; then
  exec sh ./update.sh "$@"
fi
echo "Версия: $(git log --oneline -1)"

# Пароль админ-панели раздела «Предложения». Нет в .env — спрашиваем один раз и записываем; файл создаётся сам.
# Просто Enter или запуск без терминала (cron) — случайный пароль.
if ! grep -q '^IDEAS_ADMIN_PASSWORD=.' .env 2>/dev/null; then
  password=
  while [ -t 0 ]; do
    printf 'Придумайте пароль админ-панели /admin/ (Enter — случайный): '
    read -r password || password=
    case $password in
      '') break ;;
      *[!A-Za-z0-9._-]*) echo 'Можно латинские буквы, цифры, точку, дефис и подчёркивание' ;;
      ??????????*) break ;;
      *) echo 'Нужно хотя бы 10 знаков' ;;
    esac
  done
  [ -n "$password" ] || password=$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')
  touch .env
  chmod 600 .env
  sed -i '/^IDEAS_ADMIN_PASSWORD=/d' .env
  # Последняя строка могла остаться без перевода строки.
  [ -z "$(tail -c1 .env)" ] || echo >> .env
  echo "IDEAS_ADMIN_PASSWORD=$password" >> .env
  echo "Пароль админ-панели /admin/: $password (лежит в server/.env)"
fi

# Токен YoPix: с ним подключаются редактор и Claude. Нет в .env — придумываем сами.
if ! grep -q '^YOPIX_TOKEN=.' .env 2>/dev/null; then
  token=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
  touch .env
  chmod 600 .env
  sed -i '/^YOPIX_TOKEN=/d' .env
  [ -z "$(tail -c1 .env)" ] || echo >> .env
  echo "YOPIX_TOKEN=$token" >> .env
  echo "YoPix: создан токен. Посмотреть: grep YOPIX_TOKEN server/.env"
fi

# Серверы собираются по одному: девять cargo сразу на маленьком VPS упираются в память и процессор.
# Неизменившийся сервер Docker берёт из кэша за секунды.
for service in $(awk '/^  [a-z0-9-]+:$/ { name = substr($1, 1, length($1) - 1) } /^    build:/ { print name }' docker-compose.yml); do
  echo "Сборка: $service"
  docker compose build "$service"
done
docker compose up -d
docker image prune -f > /dev/null
# Кэш сборки, не нужный больше 30 дней: остатки удалённых серверов и старые слои.
docker builder prune -f --filter until=720h > /dev/null

# Caddyfile подключён к Caddy файлом с диска, и `up` его изменения не подхватывает.
# Если Caddy видит старый текст — git заменил файл новым, а контейнер держит прежний: тогда перезапуск
# (соединения игр рвутся на пару секунд, клиенты переподключаются сами). Иначе — перечитать на лету.
if docker compose exec -T caddy cat /etc/caddy/Caddyfile 2>/dev/null | cmp -s - Caddyfile; then
  if docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile > /dev/null 2>&1; then
    echo "Caddy: настройки перечитаны"
  else
    echo "Caddy: ошибка в Caddyfile, работает прежняя версия настроек:" >&2
    docker compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile >&2 || true
  fi
else
  echo "Caddy: Caddyfile изменился — перезапускаю Caddy"
  docker compose restart caddy
fi

docker compose ps
