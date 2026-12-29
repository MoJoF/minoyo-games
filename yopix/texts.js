// Все слова редактора: русские и английские, с одинаковыми ключами (за этим следит tests/texts.test.js).

export const TEXTS = {
  ru: {
    app: { name: 'YoPix', loading: 'Точу карандаши…', failed: 'Редактор не запустился. Обновите страницу.', untitled: 'Без имени', layer: 'Слой {n}' },
    tools: {
      pencil: 'Карандаш', eraser: 'Ластик', pipette: 'Пипетка', bucket: 'Заливка', line: 'Линия', rectangle: 'Прямоугольник', ellipse: 'Эллипс',
      polygon: 'Многоугольник', select: 'Выделение рамкой', lasso: 'Лассо', wand: 'Волшебная палочка', move: 'Двигать пиксели', hand: 'Двигать холст',
    },
    options: {
      title: 'Настройки инструмента', size: 'Толщина', round: 'Круглая кисть', pixelPerfect: 'Ровная линия без лишних углов', filled: 'С заливкой',
      tolerance: 'Допуск', contiguous: 'Только соседние пиксели', allLayers: 'Смотреть на все слои', mirrorX: 'Зеркало слева направо', mirrorY: 'Зеркало сверху вниз',
      selectMode: 'Как выделять', replace: 'Заново', add: 'Добавить (Shift)', subtract: 'Вычесть (Alt)', intersect: 'Оставить общее',
      width: 'Ш', height: 'В', angle: '°', drop: 'Отпустить (Enter)', cancel: 'Вернуть (Esc)',
    },
    actions: {
      new: 'Новый рисунок', undo: 'Отменить', redo: 'Вернуть', zoomIn: 'Ближе', zoomOut: 'Дальше', fit: 'Показать целиком', grid: 'Сетка',
      swap: 'Поменять цвета местами', language: 'English', menu: 'Меню',
      cut: 'Вырезать', copy: 'Копировать', paste: 'Вставить', erase: 'Стереть', selectAll: 'Выделить всё', deselect: 'Снять выделение', invert: 'Выделить остальное',
      selectCel: 'Выделить нарисованное', grow: 'Расширить на пиксель', shrink: 'Сузить на пиксель', flipX: 'Отразить слева направо', flipY: 'Отразить сверху вниз',
      turnLeft: 'Повернуть налево', turnRight: 'Повернуть направо', canvasSize: 'Размер холста…', spriteSize: 'Растянуть картинку…', crop: 'Обрезать по выделению',
    },
    panels: { tools: 'Инструменты', palette: 'Цвета', open: 'Развернуть', close: 'Свернуть' },
    palette: { front: 'Основной цвет', back: 'Запасной цвет, рисует правой кнопкой', pick: 'Цвет {color}', add: 'Добавить цвет в палитру',
      remove: 'Убрать цвет из палитры', hex: 'Код цвета', hue: 'Тон', saturation: 'Насыщенность', value: 'Яркость', alpha: 'Непрозрачность' },
    status: { size: '{width}×{height}', cell: '{x}, {y}' },
    create: { title: 'Новый рисунок', name: 'Имя', width: 'Ширина', height: 'Высота', mode: 'Цвет', rgba: 'Любые цвета', indexed: 'Только из палитры', ok: 'Создать', cancel: 'Отмена' },
    resize: { canvas: 'Размер холста', sprite: 'Растянуть картинку', anchor: 'Где останется картинка', ok: 'Готово' },
    toast: { needLayer: 'Сначала добавьте слой', copied: 'Скопировано', nothingToCopy: 'Здесь нечего копировать' },
    errors: {
      layer_locked: 'Слой заблокирован', color_not_in_palette: 'Этого цвета нет в палитре. Добавьте его или выберите другой',
      palette_color_in_use: 'Этим цветом уже что-то нарисовано', bad_name: 'Имя должно быть от 1 до 100 знаков',
      bad_size: 'Размер от 1 пикселя', last_frame: 'Последний кадр удалить нельзя', no_cel: 'На этом слое в этом кадре пусто',
      limit: 'Это слишком много для одного рисунка',
    },
  },
  en: {
    app: { name: 'YoPix', loading: 'Sharpening pencils…', failed: 'The editor did not start. Please reload the page.', untitled: 'Untitled', layer: 'Layer {n}' },
    tools: {
      pencil: 'Pencil', eraser: 'Eraser', pipette: 'Color picker', bucket: 'Fill', line: 'Line', rectangle: 'Rectangle', ellipse: 'Ellipse',
      polygon: 'Polygon', select: 'Rectangle select', lasso: 'Lasso', wand: 'Magic wand', move: 'Move pixels', hand: 'Move canvas',
    },
    options: {
      title: 'Tool settings', size: 'Size', round: 'Round brush', pixelPerfect: 'Clean line without extra corners', filled: 'Filled',
      tolerance: 'Tolerance', contiguous: 'Only touching pixels', allLayers: 'Look at all layers', mirrorX: 'Mirror left to right', mirrorY: 'Mirror top to bottom',
      selectMode: 'Selection mode', replace: 'New', add: 'Add (Shift)', subtract: 'Subtract (Alt)', intersect: 'Keep the overlap',
      width: 'W', height: 'H', angle: '°', drop: 'Drop (Enter)', cancel: 'Put back (Esc)',
    },
    actions: {
      new: 'New drawing', undo: 'Undo', redo: 'Redo', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Fit to screen', grid: 'Grid',
      swap: 'Swap colors', language: 'Русский', menu: 'Menu',
      cut: 'Cut', copy: 'Copy', paste: 'Paste', erase: 'Erase', selectAll: 'Select all', deselect: 'Deselect', invert: 'Select the rest',
      selectCel: 'Select what is drawn', grow: 'Grow by a pixel', shrink: 'Shrink by a pixel', flipX: 'Flip left to right', flipY: 'Flip top to bottom',
      turnLeft: 'Turn left', turnRight: 'Turn right', canvasSize: 'Canvas size…', spriteSize: 'Scale the picture…', crop: 'Crop to selection',
    },
    panels: { tools: 'Tools', palette: 'Colors', open: 'Expand', close: 'Collapse' },
    palette: { front: 'Main color', back: 'Second color, drawn with the right button', pick: 'Color {color}', add: 'Add the color to the palette',
      remove: 'Remove the color from the palette', hex: 'Color code', hue: 'Hue', saturation: 'Saturation', value: 'Brightness', alpha: 'Opacity' },
    status: { size: '{width}×{height}', cell: '{x}, {y}' },
    create: { title: 'New drawing', name: 'Name', width: 'Width', height: 'Height', mode: 'Colors', rgba: 'Any color', indexed: 'Palette only', ok: 'Create', cancel: 'Cancel' },
    resize: { canvas: 'Canvas size', sprite: 'Scale the picture', anchor: 'Where the picture stays', ok: 'Done' },
    toast: { needLayer: 'Add a layer first', copied: 'Copied', nothingToCopy: 'Nothing to copy here' },
    errors: {
      layer_locked: 'The layer is locked', color_not_in_palette: 'This color is not in the palette. Add it or pick another one',
      palette_color_in_use: 'Something is already drawn with this color', bad_name: 'A name takes 1 to 100 characters',
      bad_size: 'The size starts at 1 pixel', last_frame: 'The last frame cannot be deleted', no_cel: 'This layer is empty in this frame',
      limit: 'That is too much for one drawing',
    },
  },
};
