/* Starts the page. Content first, then the name, then everything further down as the visitor gets near it. */
import { $, once, emit, calm } from './util.js';
import { load } from './data.js';
import { hero } from './hero.js';
import { timeline, build, goTo, tint } from './timeline.js';
import { setSound, soundOn } from './sound.js';

const sections = Promise.all([import('./work.js'), import('./rest.js')]);   // fetched while the content loads
await load();

/* the player is only needed once somebody presses a film */
let ready = null;
const play = async (...film) => { ready = ready || import('./player.js').then(m => { m.player(); return m; }); (await ready).play(...film); };
hero({ play });

/* ---- the plain parts ---- */
const root = document.documentElement, bar = $('top-bar'), dark = () => root.getAttribute('data-theme') === 'dark';
const theme = () => { $('theme-link').textContent = dark() ? 'Switch to light' : 'Switch to dark'; tint(); };
const swap = () => { dark() ? root.removeAttribute('data-theme') : root.setAttribute('data-theme', 'dark'); try { localStorage.setItem('anmol-theme', dark() ? 'dark' : 'light'); } catch (e) {} theme(); };
$('theme-btn').addEventListener('click', swap); $('theme-link').addEventListener('click', swap); theme();
$('still').addEventListener('click', e => { const b = e.currentTarget, stop = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', stop); b.setAttribute('aria-label', stop ? 'Play the moving pictures' : 'Pause the moving pictures'); emit('motion', !stop); });
if (calm()) $('still').hidden = true;
$('tl-sound').addEventListener('click', e => { setSound(!soundOn()); e.currentTarget.setAttribute('aria-pressed', soundOn()); });
let y0 = scrollY; const top = () => { const y = scrollY; bar.classList.toggle('solid', y > innerHeight * .6); if (Math.abs(y - y0) > 8) { bar.classList.toggle('away', y > y0 && y > innerHeight * .3); y0 = y; } };
addEventListener('scroll', top, { passive: true }); top(); bar.addEventListener('focusin', () => bar.classList.remove('away'));
const title = document.title; document.addEventListener('visibilitychange', () => { document.title = document.hidden ? 'Paused: Anmol Chandiok' : title; });

/* ---- sections ---- */
const [{ work }, { rest }] = await sections;
work({ play }); rest({ play }); timeline();

const lazy = (id, file) => once($(id), async () => { (await import(file)).default({ play }); build(); }, '900px 0px');
lazy('cut', './cut.js'); lazy('packaging', './wrap.js'); lazy('motion', './move.js'); lazy('contact', './credits.js');
import('./razor.js').then(m => m.default());

if (location.hash.length > 1 && document.getElementById(location.hash.slice(1))) requestAnimationFrame(() => goTo(location.hash.slice(1), true));
