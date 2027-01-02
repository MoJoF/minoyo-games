// Сцена для проверки читаемости. Движение здесь иллюстрирует кадры, приказов серверу нет.
import { depth, project } from '../iso.js';

/** Расставляет объекты образца по фиксированным координатам. @returns {object} Земля и неподвижные объекты. */
export function village() {
  const tiles = [], objects = [];
  const put = (type, x, y, flip = false) => objects.push({ type, x, y, z: depth(x,y), flip });
  put(0, -2, -2);
  for (const [x,y] of [[-6,0],[-3,4],[2,5],[6,-2],[5,-3],[-7,-4],[-1,-6],[-6,5],[6,4]]) put(1,x,y);
  put(2, -6, 3);
  put(2, 2, -6);
  for (let i=-9;i<-1;i++) {
    put(5, -9, i+.5);
    put(5, i+.5, -9, true);
  }
  for (const [x,y] of [[-5,-2],[-7,-1],[-7,5],[-4,5],[2,-4],[3,-4],[8,-2],[6,3],[-6,-3]]) put(3,x,y);
  for (const [x,y] of [[-3,-5],[-4,-6],[7,3],[-5,7]]) put(4,x,y);
  let seed = 349;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let x = -24; x < 24; x++) for (let y = -24; y < 24; y++) {
    const path = (x>=-1 && x<=2 && y>=-1 && y<=2) || x === 0 || y === 1 ||
      (x === -5 && y > 0 && y < 7) || y === -5 && x >= 0 || (x === 4 && y > 0 && y < 7);
    const wheat = (x >= 5 && x <= 8 && y >= 5 && y <= 8) ||
      (x >= -10 && x <= -7 && y >= 2 && y <= 4) || (x >= 4 && x <= 7 && y <= -6 && y >= -9);
    const tile = path ? 2 : wheat ? 3 : random() < .12 ? 1 : 0;
    tiles.push({ point: project(x,y), tile });
    if (path || wheat || objects.some(o => Math.abs(o.x-x) < 1 && Math.abs(o.y-y) < 1)) continue;
    const outside = (Math.max(Math.abs(x), Math.abs(y)) > 7 && (x>0 || y>0 || x<-10 || y<-10))
      && Math.abs(x)>1 && Math.abs(y-1)>1 && !(Math.abs(y+5)<2 && x>0);
    const grove = Math.sin(x*.68+y*.31) + Math.cos(y*.82-x*.13);
    if (outside && random() < .27 + .22*grove) put(random() < .09 ? 4 : 3, x, y);
  }
  return { tiles, objects };
}

/** Возвращает актёров на замкнутых маршрутах образца. @param {number} t Время в секундах.
 * @returns {object[]} Координаты в клетках, направление и фаза походки. */
export function walkers(t) {
  return [[0,-8,1,-5,1],[0,0,1,0,6],[0,0,-5,0,-1],[1,1,1,5,1],[2,1,1,1,2],
    [3,-5,2,-5,5],[3,0,-5,4,-5],[1,4,2,4,4],[2,-2,1,-4,1],[0,4,1,8,1]]
    .map(([type,a,b,c,d],i) => {
      const length = Math.hypot(c-a,d-b);
      const p = (t * 1.15 / length + i * .37) % 2, f = 1 - Math.abs(p-1);
      const x = a+(c-a)*f, y = b+(d-b)*f;
      return { type: type+6, x,y,z:depth(x,y), flip: (c-a < d-b) !== (p > 1), frame: i%4 };
    });
}
