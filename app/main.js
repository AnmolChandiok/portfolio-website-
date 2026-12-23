/* Starts the page. Content first, then the name, then everything further down as the visitor gets near it. */
import { $, $$, esc, once, emit, calm, toast, store } from './util.js';
import { load, D } from './data.js';
import { hero } from './hero.js';
import { timeline, build, session } from './timeline.js';
import { setSound, soundOn } from './sound.js';

await load();

const { player, play } = await import('./player.js');
player();
hero({ play });

/* ---- the plain parts ---- */
const root = document.documentElement;
$('theme-btn').addEventListener('click', () => {
  const dark = root.getAttribute('data-theme') !== 'dark';
  dark ? root.setAttribute('data-theme', 'dark') : root.removeAttribute('data-theme');
  try { localStorage.setItem('anmol-theme', dark ? 'dark' : 'light'); } catch (e) {}
  $('theme-color').content = dark ? '#141416' : '#F1F1F2'; emit('theme', dark);
});
$('still').addEventListener('click', e => { const b = e.currentTarget, stop = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', stop); b.setAttribute('aria-label', stop ? 'Play the moving pictures' : 'Pause the moving pictures'); emit('motion', !stop); });
if (calm()) $('still').hidden = true;
$('tl-sound').addEventListener('click', e => { setSound(!soundOn()); e.currentTarget.setAttribute('aria-pressed', soundOn()); });

let y0 = 0; const bar = $('top-bar');
addEventListener('scroll', () => { const y = scrollY; bar.classList.toggle('solid', y > innerHeight * .7); if (Math.abs(y - y0) > 8) { bar.classList.toggle('away', y > y0 && y > innerHeight * .6); y0 = y; } }, { passive: true });
bar.addEventListener('focusin', () => bar.classList.remove('away'));

/* ---- sections ---- */
const { work } = await import('./work.js');
work({ play });
const { rest } = await import('./rest.js');
rest({ play });
timeline();

const lazy = (id, file) => once($(id), async () => { const m = await import(file); m.default({ play }); build(); }, '900px 0px');
lazy('cut', './cut.js'); lazy('packaging', './wrap.js'); lazy('motion', './move.js'); lazy('contact', './credits.js');

import('./razor.js').then(m => m.default());

if (location.hash.length > 1) { const el = document.getElementById(location.hash.slice(1)); if (el) requestAnimationFrame(() => el.scrollIntoView()); }
