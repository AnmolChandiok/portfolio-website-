/* Starts the page. Content first, then the name, then everything further down as the visitor gets near it. */
import { $, once, emit, calm } from './util.js';
import { load } from './data.js';
import { hero } from './hero.js';
import { timeline, build, goTo } from './timeline.js';
import { setSound, soundOn } from './sound.js';

const sections = Promise.all([import('./work.js'), import('./rest.js')]);   // fetched while the content loads
await load();

/* the player is only needed once somebody presses a film */
let ready = null;
const play = async (...film) => { ready = ready || import('./player.js').then(m => { m.player(); return m; }); (await ready).play(...film); };
hero({ play });

/* ---- the plain parts ---- */
const root = document.documentElement, bar = $('top-bar'); let y0 = 0;
$('theme-btn').addEventListener('click', () => {
  const dark = root.getAttribute('data-theme') !== 'dark';
  dark ? root.setAttribute('data-theme', 'dark') : root.removeAttribute('data-theme');
  try { localStorage.setItem('anmol-theme', dark ? 'dark' : 'light'); } catch (e) {}
  $('theme-color').content = dark ? '#141416' : '#F1F1F2';
});
$('still').addEventListener('click', e => { const b = e.currentTarget, stop = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', stop); b.setAttribute('aria-label', stop ? 'Play the moving pictures' : 'Pause the moving pictures'); emit('motion', !stop); });
if (calm()) $('still').hidden = true;
$('tl-sound').addEventListener('click', e => { setSound(!soundOn()); e.currentTarget.setAttribute('aria-pressed', soundOn()); });
addEventListener('scroll', () => { const y = scrollY; bar.classList.toggle('solid', y > innerHeight * .7); if (Math.abs(y - y0) > 8) { bar.classList.toggle('away', y > y0 && y > innerHeight * .6); y0 = y; } }, { passive: true });
bar.addEventListener('focusin', () => bar.classList.remove('away'));
const title = document.title; document.addEventListener('visibilitychange', () => { document.title = document.hidden ? 'Paused: Anmol Chandiok' : title; });

/* ---- sections ---- */
const [{ work }, { rest }] = await sections;
work({ play }); rest({ play }); timeline();

const lazy = (id, file) => once($(id), async () => { (await import(file)).default({ play }); build(); }, '900px 0px');
lazy('cut', './cut.js'); lazy('packaging', './wrap.js'); lazy('motion', './move.js'); lazy('contact', './credits.js');
import('./razor.js').then(m => m.default());

if (location.hash.length > 1 && document.getElementById(location.hash.slice(1))) requestAnimationFrame(() => goTo(location.hash.slice(1), true));
