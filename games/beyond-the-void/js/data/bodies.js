// Небесные тела. measured — измерено, источник и дата рядом; assumed — условно, для игры.
// Рельеф и цвет пока условные: карты высот NASA придут на этапе 5.
const NSSDCA = 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/';

export const BODIES = {
  moon: {
    id: 'moon',
    facts: { radiusKm: { value: 1737.4, kind: 'measured', source: `${NSSDCA}moonfact.html`, date: '2026-12-30' } },
    terrain: { radius: 1737400, seed: 11, relief: 2200, pits: [0.95, 0.9, 0.9], bowl: 0.36, kind: 'assumed' },
    look: { low: [0.062, 0.062, 0.065], high: [0.165, 0.16, 0.152], steep: [0.18, 0.175, 0.168], span: [-4200, 3600], ambient: 0.01, sky: 0, bright: 0.58, kind: 'assumed' },
    air: null,
  },
  mars: {
    id: 'mars',
    facts: {
      radiusKm: { value: 3389.5, kind: 'measured', source: `${NSSDCA}marsfact.html`, date: '2026-12-30' },
      scaleHeightKm: { value: 11.0, kind: 'measured', source: `${NSSDCA}marsfact.html`, date: '2026-12-30' },
    },
    terrain: { radius: 3389500, seed: 7, relief: 5000, pits: [0.62], bowl: 0.15, kind: 'assumed' },
    look: { low: [0.20, 0.095, 0.055], high: [0.50, 0.27, 0.145], steep: [0.16, 0.10, 0.08], span: [-6000, 7000], ambient: 0.03, sky: 0.18, bright: 0.95, kind: 'assumed' },
    air: { height: 11.0, fade: [0.017, 0.020, 0.024], tint: [0.97, 0.77, 0.50], power: 11, kind: 'assumed' },
  },
};
