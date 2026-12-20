/* ============================================================================
   МОНОПОЛИЯ — точка входа: подключает модули и запускает игру
   ============================================================================ */
import './state.js';
import './data.js';
import './engine.js';
import './fx.js';
import './achv.js';
import './board.js';
import './panel.js';
import './modals.js';
import './audio.js';
import './auction.js';
import './trade.js';
import './debt.js';
import './rules.js';
import './turn.js';
import './bots.js';
import './setup.js';
import './field.js';
import './net.js';
import './render.js';
import './hooks.js';

import { loadIcons } from './engine.js';
import { resize, renderLoop } from './render.js';
import { openSetup } from './setup.js';
import { startBotWatch } from './bots.js';
import { achLoad } from './achv.js';

/* init (бывший блок «init» внутри index.html) */
achLoad();
loadIcons();
resize();
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
openSetup();
startBotWatch();
requestAnimationFrame(renderLoop);
