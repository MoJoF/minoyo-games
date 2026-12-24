// Колесо мыши: над меню и чатом листает то, что под курсором, а в зале переключает цель взаимодействия (docs/08 §5).

/** Ближайшая к элементу часть экрана со своей прокруткой, в которой есть куда листать; null — такой нет. */
function scrollAreaOf(el) {
  for (let area = el instanceof Element ? el : null; area; area = area.parentElement) {
    if (area.scrollHeight > area.clientHeight && /auto|scroll/.test(getComputedStyle(area).overflowY)) return area;
  }
  return null;
}

export class WheelSwitchInput {
  /** @param {EventTarget} target */
  constructor(target) {
    this.dir = 0;
    target.addEventListener('wheel', (e) => {
      // Ctrl и колесо — масштаб страницы: в игре он не нужен нигде.
      const area = e.ctrlKey ? null : scrollAreaOf(e.target);
      if (!area) {
        if (e.deltaY !== 0) this.dir = Math.sign(e.deltaY);
        e.preventDefault();
        return;
      }
      // Листает сам браузер. Но в выбранном числовом поле колесо меняло бы число — там листаем вместо него.
      if (e.target.type === 'number') {
        e.preventDefault();
        area.scrollTop += e.deltaY;
      }
    }, { passive: false });
  }

  consumeSwitch() {
    const dir = this.dir;
    this.dir = 0;
    return dir;
  }
}
