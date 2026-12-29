# Ually для CrazyGames

```bash
npm install          # один раз
npm run build        # dist/ (три файла) и dist/ually-crazygames.zip
npm run images       # images/cover-*.png: три обложки
node build.mjs --check && npm run videos   # videos/*.mp4: два ролика-превью
```

`dist/`, `videos/` и `node_modules/` в git не попадают. Всё собирается из файлов игры, поэтому после правок в игре достаточно собрать заново.

## Что загружать

| Куда | Что |
| --- | --- |
| Файлы игры | `dist/index.html`, `dist/ually.js`, `dist/font-license.txt` (около 0,8 МБ) |
| Cover, landscape 1920×1080 | `images/cover-1920x1080.png` |
| Cover, portrait 800×1200 | `images/cover-800x1200.png` |
| Cover, square 800×800 | `images/cover-800x800.png` |
| Preview video, landscape | `videos/preview-landscape.mp4` |
| Preview video, portrait | `videos/preview-portrait.mp4` |
| Название, описание, управление | из `page.md` |

Отправляют через https://developer.crazygames.com. В форме:

- **Progress save:** Yes, using the Data Module. Без этой отметки модуль Data выключен, и прогресс останется только в браузере.
- **Orientation:** и горизонтальная, и вертикальная. Телефоны и планшеты поддерживаются.
- Сначала идёт Basic Launch (без рекламы, смотрят на игроков), потом по их решению Full Launch. Рекламы в игре нет.

## Чем сборка отличается от сайта

- Подключён SDK CrazyGames v3 (`sdk.js`): прогресс в модуле Data, язык из `user.systemInfo.locale`, тип устройства, настройка `muteAudio`, `loadingStart/Stop`, `gameplayStart/Stop`, `happytime` в финале. Без SDK игра тоже запускается.
- Нет кнопки полного экрана, пункта меню и клавиши F: CrazyGames запрещает свои.
- Нет заставки Minoyo Project: CrazyGames просит сразу пускать в игру, остаётся одно нажатие на экране с названием.
- Языки те же восемь: RU, EN, DE, ES, FR, ZH, JA, KO. Незнакомый язык превращается в английский.
- Код в одном файле, сжат и запутан, тексты зашифрованы.

Подстановки перечислены в `HOOKS` в `build.mjs`. Если код игры изменится и подстановка не найдёт своё место, сборка остановится с ошибкой.

## Проверить перед отправкой

Проверено только в Chrome без окна на localhost, где SDK работает в локальном режиме. В их QA-инструменте (Preview) нужно посмотреть:

- сохраняется ли прогресс после перезагрузки, в том числе после смены языка в меню;
- скачиваются ли «карта памяти» и песни из рамки сайта (если нет, карту можно перенести кодом);
- звук на настоящем айфоне, управление на телефоне и геймпаде;
- Safari, Edge.

Переводы, кроме русского, носители языка не читали.
