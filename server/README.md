# Игровые серверы (VPS Kamatera)

Сайт с играми лежит на Cloudflare Pages, а их серверы работают здесь, в Docker.
Всё запускается одной командой из этой папки.

| Сервис     | Папка          | Адрес для игры                                  |
|------------|----------------|-------------------------------------------------|
| `caddy`    | —              | HTTPS на 80/443, сертификат Let's Encrypt сам   |
| `game`     | `supermarket/` | `wss://market.aurora-friend.store/`             |
| `arkanoid` | `arkanoid/`    | `wss://market.aurora-friend.store/arkanoid/ws`  |
| `capture`  | `capture/`     | `wss://market.aurora-friend.store/capture/ws`   |
| `monopoly` | `monopoly/`    | `wss://market.aurora-friend.store/monopoly/ws`  |
| `onoyo`    | `onoyo/`       | `wss://market.aurora-friend.store/onoyo/ws`     |
| `almost`   | `almost/`      | `wss://market.aurora-friend.store/almost/ws`    |
| `one-hour` | `one-hour/`    | `wss://market.aurora-friend.store/one-hour/ws`  |
| `flood`    | `flood/`       | `wss://market.aurora-friend.store/flood/ws`     |
| `ideas`    | `ideas/`       | `https://market.aurora-friend.store/ideas/` — раздел «Предложения» и админ-панель сайта |

Наружу открыты только порты 80 и 443 (Caddy). Серверы игр доступны только через него.

## Первый запуск

```sh
git clone https://github.com/MoJoF/minoyo-games.git
cd minoyo-games/server
cp .env.example .env        # при необходимости поправить
docker compose up -d --build
docker compose ps           # game, arkanoid и capture — healthy, caddy — Up
```

### Переход со старой выкладки Supermarket

Проект называется как раньше, `supermarket-paradise`. Поэтому тома со снимками магазинов
и сертификатами Caddy подхватятся сами. Перед первым запуском:

```sh
docker compose -f /opt/supermarket-paradise/deploy/docker-compose.yml down   # старый стек (путь — ваш)
docker rm -f $(docker ps -aq --filter "name=arkanoid")                        # прошлый пробный арканоид на 8082, если остался
```

После этого запустите `docker compose up -d --build`, как выше. Снимки магазинов не пропадут:
они лежат в томе `supermarket-paradise_game-data`, а `down` без `-v` тома не трогает.

Порт 8082 больше не нужен, его можно закрыть в файрволе.

## Обновление

```sh
sh ~/minoyo-games/server/update.sh            # последняя версия main
sh ~/minoyo-games/server/update.sh ab51399    # откат на коммит
```

Пересобираются только изменившиеся контейнеры. Изменённый `Caddyfile` скрипт применяет сам (перечитывает настройки Caddy
или, если контейнер видит старый файл, перезапускает Caddy на пару секунд).

## Полезные команды

```sh
docker compose logs -f arkanoid       # журнал одного сервиса (game, arkanoid, capture, monopoly, onoyo, almost, one-hour, flood, ideas, caddy)
docker compose restart game
docker compose ps
curl https://market.aurora-friend.store/            # Supermarket Paradise server: … rooms
curl https://market.aurora-friend.store/arkanoid/   # arkanoid-server ok: rooms …, connections …
curl https://market.aurora-friend.store/capture/    # capture-server ok: rooms …, players …, connections …
curl https://market.aurora-friend.store/monopoly/   # monopoly-server ok: rooms …, connections …
curl https://market.aurora-friend.store/onoyo/      # onoyo-server ok: rooms …, connections …
curl https://market.aurora-friend.store/almost/     # almost-server ok: rooms …, connections …
curl https://market.aurora-friend.store/one-hour/   # one-hour-server ok: rooms …, connections …
curl https://market.aurora-friend.store/flood/      # flood-server ok: rooms …, connections …
```

## Резервные копии магазинов и предложений

`sh backup.sh` — архив тома в `/opt/backups/supermarket-paradise`, хранится 7 дней.
Для запуска раз в сутки добавьте в `sudo crontab -e`:

```
30 4 * * * sh /home/ВАШ_ПОЛЬЗОВАТЕЛЬ/minoyo-games/server/backup.sh >> /var/log/shops-backup.log 2>&1
```

## Настройки (`.env`)

| Переменная         | Для кого    | Что это                                          |
|--------------------|-------------|--------------------------------------------------|
| `DOMAIN`           | Caddy       | Домен сервера                                    |
| `ALLOWED_ORIGINS`  | Supermarket | Сайты, с которых можно подключаться              |
| `ARKANOID_ORIGINS` | Арканоид    | То же для арканоида; `*.домен` — все поддомены   |
| `CAPTURE_ORIGINS`  | The Capture | То же для Capture; `http://localhost:*` — любой порт |
| `MONOPOLY_ORIGINS` | Монополия  | То же для Монополии; `http://localhost:*` — любой порт |
| `ONOYO_ORIGINS`    | Onoyo       | То же, что для арканоида                         |
| `ALMOST_ORIGINS`   | Almost      | То же, что для арканоида                         |
| `ONE_HOUR_ORIGINS` | Буквально на час | То же, что для арканоида                    |
| `FLOOD_ORIGINS`    | Потоп       | То же, что для арканоида                         |
| `IDEAS_ORIGINS`    | Предложения | То же                                            |
| `IDEAS_ADMIN_PASSWORD` | Предложения | Пароль админ-панели `/admin/`; если его нет, придумает `update.sh` |

## Новый сервер игры

1. Папка `server/<игра>/` со своим `Dockerfile`.
2. Сервис в `docker-compose.yml` без `ports:`.
3. Блок `handle_path /<игра>/* { reverse_proxy <сервис>:<порт> }` в `Caddyfile` перед `handle`.
