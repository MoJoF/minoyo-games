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
| `one-hour` | `one-hour/`    | `wss://market.aurora-friend.store/one-hour/ws`  |
| `ideas`    | `ideas/`       | `https://market.aurora-friend.store/ideas/` — раздел «Предложения» и админ-панель сайта |
| `yopix`    | `yopix/`       | `https://market.aurora-friend.store/yopix/` — редактор YoPix: API и MCP |

Наружу открыты только порты 80 и 443 (Caddy). Серверы игр доступны только через него.

## Первый запуск

```sh
git clone https://github.com/MoJoF/minoyo-games.git
cd minoyo-games/server
cp .env.example .env        # при необходимости поправить
sh update.sh                # скачать образы и запустить
docker compose ps           # game, arkanoid и capture — healthy, caddy — Up
```

### Переход со старой выкладки Supermarket

Проект называется как раньше, `supermarket-paradise`. Поэтому тома со снимками магазинов
и сертификатами Caddy подхватятся сами. Перед первым запуском:

```sh
docker compose -f /opt/supermarket-paradise/deploy/docker-compose.yml down   # старый стек (путь — ваш)
docker rm -f $(docker ps -aq --filter "name=arkanoid")                        # прошлый пробный арканоид на 8082, если остался
```

После этого запустите `sh update.sh`, как выше. Снимки магазинов не пропадут:
они лежат в томе `supermarket-paradise_game-data`, а `down` без `-v` тома не трогает.

Порт 8082 больше не нужен, его можно закрыть в файрволе.

## Обновление

```sh
sh ~/minoyo-games/server/update.sh            # последняя версия main
sh ~/minoyo-games/server/update.sh ab51399    # откат на коммит
```

VPS ничего не компилирует: после пуша в `main` образы собирает GitHub Actions (workflow «Образы серверов»)
и кладёт в `ghcr.io`. Запускайте скрипт, когда он закончился. Перезапускаются только изменившиеся контейнеры. Изменённый `Caddyfile` скрипт применяет сам (перечитывает настройки Caddy
или, если контейнер видит старый файл, перезапускает Caddy на пару секунд).

Перед этим скрипт проверяет `docker-compose.yml` и `Caddyfile`. Нашлась ошибка — он показывает её, ничего не применяет
и возвращает папку на версию, которая работала. Те же проверки идут на GitHub при каждом пуше.

## Полезные команды

```sh
docker compose logs -f arkanoid       # журнал одного сервиса (game, arkanoid, capture, monopoly, onoyo, one-hour, ideas, yopix, caddy)
docker compose restart game
docker compose ps
curl https://market.aurora-friend.store/            # Supermarket Paradise server: … rooms
curl https://market.aurora-friend.store/arkanoid/   # arkanoid-server ok: rooms …, connections …
curl https://market.aurora-friend.store/capture/    # capture-server ok: rooms …, players …, connections …
curl https://market.aurora-friend.store/monopoly/   # monopoly-server ok: rooms …, connections …
curl https://market.aurora-friend.store/onoyo/      # onoyo-server ok: rooms …, connections …
curl https://market.aurora-friend.store/one-hour/   # one-hour-server ok: rooms …, connections …
curl https://market.aurora-friend.store/yopix/healthz  # yopix-server ok
```

## Резервные копии магазинов, предложений и рисунков YoPix

`sh backup.sh` — архив каждого тома в `/opt/backups/supermarket-paradise`, хранится 7 дней. Каждый архив скрипт
прочитывает целиком; не вышло — пишет «ОШИБКА» в журнал и не трогает прежние копии. Эти копии лежат на том же сервере:
от поломки самого VPS они не спасут. Подключите облако (ниже) или время от времени скачивайте папку к себе.
Для запуска раз в сутки добавьте в `sudo crontab -e`:

```
30 4 * * * sh /home/ВАШ_ПОЛЬЗОВАТЕЛЬ/minoyo-games/server/backup.sh >> /var/log/shops-backup.log 2>&1
```

### Копия в облаке (Cloudflare R2)

1. В панели Cloudflare создайте **закрытый** бакет R2: в архивах есть предложения посетителей и рисунки.
2. R2 → **Manage API tokens** → токен с правом **Object Read & Write** только на этот бакет.
3. Впишите в `server/.env` на VPS (не в репозиторий) четыре строки из примера `.env.example`:
   `BACKUP_R2_KEY_ID`, `BACKUP_R2_SECRET`, `BACKUP_R2_ENDPOINT`, `BACKUP_R2_BUCKET`.
4. Проверьте: `sudo sh server/backup.sh`. В конце должно быть «копия в облаке».

Каждый запуск сначала проверяет запись ключей и доступ к бакету, потом отправляет архивы в папку `minoyo/`.
В облаке они хранятся 30 дней. Все четыре строки пустые — скрипт про облако молчит; заданы с ошибкой или
ключ не принят — пишет «ОШИБКА», копии на сервере при этом сделаны.

Восстановление: скачайте нужный архив из бакета в `/opt/backups/supermarket-paradise` и дальше как из обычной копии.

## Настройки (`.env`)

| Переменная         | Для кого    | Что это                                          |
|--------------------|-------------|--------------------------------------------------|
| `DOMAIN`           | Caddy       | Домен сервера                                    |
| `ALLOWED_ORIGINS`  | Supermarket | Сайты, с которых можно подключаться              |
| `ARKANOID_ORIGINS` | Арканоид    | То же для арканоида; `*.домен` — все поддомены   |
| `CAPTURE_ORIGINS`  | The Capture | То же для Capture; `http://localhost:*` — любой порт |
| `MONOPOLY_ORIGINS` | Монополия  | То же для Монополии; `http://localhost:*` — любой порт |
| `ONOYO_ORIGINS`    | Onoyo       | То же, что для арканоида                         |
| `ONE_HOUR_ORIGINS` | Буквально на час | То же, что для арканоида                    |
| `IDEAS_ORIGINS`    | Предложения | То же                                            |
| `BACKUP_R2_*`      | `backup.sh` | Копия архивов в Cloudflare R2, см. выше          |
| `IDEAS_ADMIN_PASSWORD` | Предложения | Пароль админ-панели `/admin/`; если его нет, придумает `update.sh` |
| `YOPIX_TOKEN`      | YoPix       | Токен для редактора и Claude, от 24 знаков; если его нет, придумает `update.sh` |
| `YOPIX_ORIGINS`    | YoPix       | То же, что для арканоида                         |

## YoPix

После обновления `update.sh` сам создаёт токен. Посмотреть его: `grep YOPIX_TOKEN ~/minoyo-games/server/.env`.

- Редактор: кнопка с облаком, адрес `https://market.aurora-friend.store/yopix` и токен.
- Claude Code на своём компьютере, один раз:

```sh
claude mcp add --scope user --transport http yopix https://market.aurora-friend.store/yopix/mcp --header "Authorization: Bearer ТОКЕН"
```

Проверка с VPS:

```sh
curl -o /dev/null -w '%{http_code}\n' https://market.aurora-friend.store/yopix/api/v1/projects   # 401: без токена закрыто
```

Токен утёк: удалите строку `YOPIX_TOKEN` из `.env` и запустите `update.sh`, он сделает новый. Старый сразу перестанет работать.

Восстановить рисунки из копии:

```sh
docker compose stop yopix
docker run --rm -v supermarket-paradise_yopix-data:/data -v /opt/backups/supermarket-paradise:/backup alpine \
  sh -c 'rm -rf /data/* && tar xzf /backup/yopix-ДАТА.tar.gz -C /data'
docker compose start yopix
```

Копия из архива заменяет всё, что есть в томе. Один удалённый рисунок проще достать из корзины: 30 дней он лежит в `/data/trash`.

## Чем серверы отличаются

| Сервер | Кто считает игру | Комната | Связь оборвалась | Сообщение и частота | Очередь игроку |
|---|---|---|---|---|---|
| `onoyo`, `one-hour` | браузер хоста | до 4 | место ждёт 20 с, возврат по `key` | 64 КБ, 120 в секунду | 512 штук, 1 МБ |
| `arkanoid` | браузер хоста | до 4 | место сразу свободно | то же | то же |
| `capture` | браузер хоста | до 20 | место ждёт 30 с, возврат по `token` | то же, снимки двоичные | то же |
| `monopoly` | браузер хоста | до 6 | возврат на место по имени | 64 КБ, 20 неверных — отключение | то же |
| `supermarket` | сервер, 20 раз в секунду | до 8 | место ждёт 30 с, после перезапуска 5 минут | 2 МБ, около 200 в секунду | 256 штук, 4 МБ |

Кто не успевает читать свою очередь, того сервер отключает; игра подключится заново. Подключаться можно только
с сайтов из `*_ORIGINS`. Пароль или токен есть у админ-панели (`ideas`) и `yopix`, в комнаты игр входят по коду.

Общее лежит в `shared/`: `outbox.rs` — очередь с лимитами (все, кроме Supermarket), `rooms.rs` — готовый сервер комнат
для Арканоида, Onoyo и «Буквально на час»: у них в `main.rs` только имя, порт, число игроков и ожидание.
Правка `shared/` меняет метку образа у всех, кто им пользуется (`image-tag.sh`).

## Новый сервер игры

1. Папка `server/<игра>/` со своим `Dockerfile`.
2. Сервис в `docker-compose.yml` без `ports:`.
3. Блок `handle_path /<игра>/* { reverse_proxy <сервис>:<порт> }` в `Caddyfile` перед `handle`.
