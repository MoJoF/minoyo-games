// Все слова пульта.
export const TEXT = {
  title: 'Студия звука', play: 'Играть', stop: 'Стоп', tension: 'Напряжение', tensionInfo: 'Сколько слоёв слышно: в игре это спокойствие или бой', volume: 'Громкость',
  songs: 'Песни', demo: 'Пробы по стилям', compose: 'Сочинить', style: 'Стиль', key: 'Тональность', any: 'любая', bpm: 'Темп', seed: 'Зерно', make: 'Сочинить', another: 'Другой вариант', sounds: 'Звуки',
  mute: (t) => `Заглушить: ${t}`, solo: (t) => `Только эта дорожка: ${t}`, level: (t) => `Громкость: ${t}`, wav: 'Скачать WAV', copy: 'Скопировать партитуру', copied: 'Скопировано', drawing: 'Рисуем файл…', broken: (why) => `Не играется: ${why}`, noSongs: 'В этом файле нет песен',
  about: (s, f) => `${s.key}, ${s.bpm} уд/мин, ${clock(f.seconds)}, нот ${f.notes}`, part: (p) => `Перейти к разделу ${p}`, group: { ui: 'Кнопки', gun: 'Выстрелы', blade: 'Клинки', blast: 'Взрывы', hit: 'Удары', work: 'Работа', place: 'Места' },
};
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
