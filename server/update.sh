#!/bin/sh
# Обновление серверов на VPS: sh server/update.sh [коммит]
#   без аргумента — последняя версия ветки main с GitHub;
#   с коммитом — откат на эту версию (например, sh server/update.sh ab51399). Вернуться к main — без аргумента.
# Снимки магазинов лежат в томе и не теряются; при остановке сервер сам сохраняет комнаты.
# Перезапускаются только изменившиеся серверы, остальные игры продолжают работать.
# Изменённый Caddyfile применяется сам, других команд вводить не нужно.
# Ошибка в docker-compose.yml или Caddyfile — ничего не применяется, папка возвращается на прежнюю версию.
set -eu
cd "$(dirname "$0")"
before=$(cksum < update.sh)
# Версия, которая работает сейчас: к ней возвращаемся, если новые настройки с ошибкой.
working=${WORKING_COMMIT:-$(git rev-parse HEAD)}
git fetch --quiet origin
if [ "${1:-}" != "" ]; then
  git checkout --quiet --detach "$1"
else
  git checkout --quiet main
  git pull --quiet --ff-only origin main
fi
# Обновился сам скрипт — дальше работает его новая версия, второй раз запускать не нужно.
if [ "$(cksum < update.sh)" != "$before" ]; then
  WORKING_COMMIT=$working exec sh ./update.sh "$@"
fi
echo "Версия: $(git log --oneline -1)"

# Настройки проверяем до любых изменений: Caddy один на все игры, и с ошибкой в Caddyfile он не запустится.
# Вернуть папку на прежнюю версию нужно и потому, что после перезагрузки VPS Caddy прочитал бы файл с диска.
check_settings() {
  docker compose config --quiet &&
    docker compose run --rm --no-deps -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile < /dev/null
}
if ! report=$(check_settings 2>&1); then
  echo "$report" >&2
  git checkout --quiet --detach "$working"
  echo "Настройки не прошли проверку (причина выше). Ничего не применено, игры работают на прежней версии:" >&2
  echo "  $(git log --oneline -1)" >&2
  exit 1
fi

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

# Серверы здесь не компилируются: образы собирает GitHub Actions (.github/workflows/server-images.yml).
# Метка образа — хэш исходников сервера в нынешней версии (image-tag.sh), поэтому откат берёт прежние образы.
# Метки записываются в .env, чтобы и ручной «docker compose up -d» брал те же образы.
touch .env
chmod 600 .env
sed -i '/^TAG_/d' .env
[ -z "$(tail -c1 .env)" ] || echo >> .env
for dir in */; do
  dir=${dir%/}
  [ -f "$dir/Dockerfile" ] || continue
  echo "TAG_$(echo "$dir" | tr 'a-z-' 'A-Z_')=$(sh ./image-tag.sh "$dir")" >> .env
done
if ! docker compose pull; then
  echo "Образы не скачались. Если коммит только что запушен, дождитесь конца «Образы серверов»:" >&2
  echo "https://github.com/MoJoF/minoyo-games/actions  Игры продолжают работать на прежней версии." >&2
  exit 1
fi
docker compose up -d --no-build
# Прежние версии образов занимают диск; при откате они скачаются снова.
docker image prune -af > /dev/null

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
