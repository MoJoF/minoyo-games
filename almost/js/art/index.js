// Из чего собраны фигуры: для каждой — части на листе её стороны (0 спереди, 1 сзади, 2 сбоку). У вещей лист один.
import * as aurora from './aurora.js';
import * as odd from './odd.js';
import * as rachel from './rachel.js';
import * as richard from './richard.js';
import * as tenant from './tenant.js';
import * as things from './things.js';
export const PARTS = { tenant: tenant.parts, aurora: aurora.parts, richard: richard.parts, rachel: rachel.parts, things: things.parts, odd: odd.parts };
