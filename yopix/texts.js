// Все слова редактора: русские и английские, с одинаковыми ключами (за этим следит tests/texts.test.js).

export const TEXTS = {
  ru: {
    app: { name: 'YoPix', loading: 'Точу карандаши…', failed: 'Редактор не запустился. Обновите страницу.', untitled: 'Без имени', layer: 'Слой {n}' },
    tools: { pencil: 'Карандаш' },
    actions: {
      new: 'Новый рисунок', undo: 'Отменить', redo: 'Вернуть', zoomIn: 'Ближе', zoomOut: 'Дальше', fit: 'Показать целиком', grid: 'Сетка',
      swap: 'Поменять цвета местами', language: 'English',
    },
    panels: { tools: 'Инструменты', palette: 'Цвета', open: 'Развернуть', close: 'Свернуть' },
    palette: { front: 'Основной цвет', back: 'Запасной цвет, рисует правой кнопкой', pick: 'Цвет {color}', add: 'Добавить основной цвет в палитру' },
    status: { size: '{width}×{height}', cell: '{x}, {y}' },
    create: { title: 'Новый рисунок', name: 'Имя', width: 'Ширина', height: 'Высота', mode: 'Цвет', rgba: 'Любые цвета', indexed: 'Только из палитры', ok: 'Создать', cancel: 'Отмена' },
    toast: { needLayer: 'Сначала добавьте слой' },
    errors: {
      layer_locked: 'Слой заблокирован', color_not_in_palette: 'Этого цвета нет в палитре. Добавьте его или выберите другой',
      palette_color_in_use: 'Этим цветом уже что-то нарисовано', bad_name: 'Имя должно быть от 1 до 100 знаков',
      bad_size: 'Размер от 1 пикселя', last_frame: 'Последний кадр удалить нельзя', no_cel: 'На этом слое в этом кадре пусто',
      limit: 'Это слишком много для одного рисунка',
    },
  },
  en: {
    app: { name: 'YoPix', loading: 'Sharpening pencils…', failed: 'The editor did not start. Please reload the page.', untitled: 'Untitled', layer: 'Layer {n}' },
    tools: { pencil: 'Pencil' },
    actions: {
      new: 'New drawing', undo: 'Undo', redo: 'Redo', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Fit to screen', grid: 'Grid',
      swap: 'Swap colors', language: 'Русский',
    },
    panels: { tools: 'Tools', palette: 'Colors', open: 'Expand', close: 'Collapse' },
    palette: { front: 'Main color', back: 'Second color, drawn with the right button', pick: 'Color {color}', add: 'Add the main color to the palette' },
    status: { size: '{width}×{height}', cell: '{x}, {y}' },
    create: { title: 'New drawing', name: 'Name', width: 'Width', height: 'Height', mode: 'Colors', rgba: 'Any color', indexed: 'Palette only', ok: 'Create', cancel: 'Cancel' },
    toast: { needLayer: 'Add a layer first' },
    errors: {
      layer_locked: 'The layer is locked', color_not_in_palette: 'This color is not in the palette. Add it or pick another one',
      palette_color_in_use: 'Something is already drawn with this color', bad_name: 'A name takes 1 to 100 characters',
      bad_size: 'The size starts at 1 pixel', last_frame: 'The last frame cannot be deleted', no_cel: 'This layer is empty in this frame',
      limit: 'That is too much for one drawing',
    },
  },
};
