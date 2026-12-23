/* The razor. Pick it from the timeline or press C, then cut anything on the page.
   The thing you cut is copied, the copy is sliced where the blade landed, and the pieces drift apart.
   Cut a piece again and it splits again. V, Esc or Ctrl+Z puts everything back. */
import { $, $$, clamp, calm, store, toast, touchy, typing } from './util.js';
import { session } from './timeline.js';
import { snip } from './sound.js';

/* what counts as one thing: whole components first, then loose text and pictures */
const PARTS = '.ltr, .clip, .stage, .word, .tab, .btn, .track>span, .jr-clip, .jr-text, .jr-pics>*, .way, .site-card, .deva, .about-pic, figure, .mon, .beats, .graph, .spacing, .lab, #yours-card, .logo, .presets button';
const TEXT = 'h1, h2, h3, p, li, dt, dd, label, figcaption, a', LOOSE = 'img, span';
const VARS = ['--c', '--text', '--ground', '--panel', '--tone', '--dim', '--hair', '--ar', '--f', '--x', '--cx', '--at', '--off'];
const BLADE = '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-45 12 12)"><rect x="2.5" y="6.8" width="19" height="10.4" rx="1.6" fill="#fff" stroke="#121214" stroke-width="1.7"/><path d="M7 12h10" stroke="#121214" stroke-width="1.7"/><circle cx="7" cy="12" r="1.7" fill="#121214"/><circle cx="17" cy="12" r="1.7" fill="#121214"/></g></svg>';

const cutUp = new Map();   // element -> { cuts, shards, box, timer }
let on = false, blade = null, watch = 0;

const canvases = el => $$('canvas', el).concat(el.matches('canvas') ? [el] : []);

/* one sliver of the thing: a full copy that only shows the part between two cuts */
function sliver(el, look, box, from, to) {
  /* ids stay on the copy so its styles still match; the original comes first in the page, so lookups keep finding that one */
  const c = el.cloneNode(true), s = look.css;
  c.classList.add('shard'); c.classList.remove('was-cut'); c.setAttribute('aria-hidden', 'true'); c.inert = true;
  look.vars.forEach(([k, v]) => { if (v) c.style.setProperty(k, v); });
  Object.assign(c.style, {
    left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', maxWidth: 'none', minWidth: '0',
    color: s.color, backgroundColor: s.backgroundColor, fontFamily: s.fontFamily, fontSize: s.fontSize, fontWeight: s.fontWeight, fontStretch: s.fontStretch, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing, textAlign: s.textAlign, boxShadow: s.boxShadow,
    clipPath: `inset(-12% ${(100 - to * 100).toFixed(3)}% -12% ${(from * 100).toFixed(3)}%)`
  });
  $$('*', c).slice(0, look.inner.length).forEach((d, k) => {
    if (!d.style) return; const [ink, fill] = look.inner[k];
    d.style.color = ink; if (fill !== 'rgba(0, 0, 0, 0)') d.style.backgroundColor = fill;
  });
  const typed = $$('input', el); $$('input', c).forEach((n, k) => { n.value = typed[k].value; });   // copies start out empty
  canvases(c).forEach((t, k) => {   // canvases do not copy their pixels
    try { t.width = look.pics[k].width; t.height = look.pics[k].height; t.getContext('2d').drawImage(look.pics[k], 0, 0); t.style.opacity = 1; } catch (e) {}
  });
  return c;
}

function slice(el, atX) {
  const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 6) return;
  const g = cutUp.get(el) || { cuts: [], shards: [] };
  g.cuts.push(clamp(atX, .02, .98)); g.cuts.sort((a, b) => a - b);

  const box = { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }, edges = [0, ...g.cuts, 1], n = edges.length - 1;
  const css = getComputedStyle(el), look = {
    css, vars: VARS.map(v => [v, css.getPropertyValue(v)]),
    inner: $$('*', el).slice(0, 90).map(x => { const k = getComputedStyle(x); return [k.color, k.backgroundColor]; }),
    pics: canvases(el).map(f => f.id === 'stage-3d' && session.view ? session.view() : f)
  };
  const spread = Math.min(26, 9 + box.w * .012), tilt = (box.w > 700 ? .25 : 1.1) * (box.h > 260 ? .5 : 1), before = g.shards.map(s => s._to);
  const old = g.shards; g.shards = [];
  for (let i = 0; i < n; i++) {
    const c = sliver(el, look, box, edges[i], edges[i + 1]), m = i - (n - 1) / 2;
    c._to = `translate(${(m * spread).toFixed(1)}px,${((i % 2 ? 1 : -1) * Math.min(9, box.h * .05)).toFixed(1)}px) rotate(${(m * tilt).toFixed(2)}deg)`;
    c.style.transform = before[Math.min(i, before.length - 1)] || 'none';
    document.body.appendChild(c); g.shards.push(c); void c.offsetWidth; c.style.transform = c._to;
  }
  old.forEach(s => s.remove());
  el.classList.add('was-cut'); g.box = box; cutUp.set(el, g); guard();
  clearTimeout(g.timer); g.timer = setTimeout(() => heal(el), 7000);

  const flash = document.createElement('div'); flash.className = 'slash';
  Object.assign(flash.style, { left: box.x + box.w * atX + 'px', top: box.y - 24 + 'px', height: box.h + 48 + 'px' });
  document.body.appendChild(flash); setTimeout(() => flash.remove(), 450);
}

/* the pieces slide back together and the original takes over again */
function heal(el) {
  const g = cutUp.get(el); if (!g) return;
  clearTimeout(g.timer); cutUp.delete(el); g.shards.forEach(s => { s.style.transform = 'none'; });
  setTimeout(() => { g.shards.forEach(s => s.remove()); if (!cutUp.has(el)) el.classList.remove('was-cut'); }, calm() ? 0 : 480);
}
const healAll = () => [...cutUp.keys()].forEach(heal);

/* pieces only make sense while the thing they came from stays put: if it is filtered away, rewritten or scrolls off, they go at once */
function guard() {
  if (watch) return;
  watch = setInterval(() => {
    cutUp.forEach((g, el) => {
      const r = el.getBoundingClientRect(), b = g.box; if (el.isConnected && r.width && Math.abs(r.left + scrollX - b.x) < 12 && Math.abs(r.top + scrollY - b.y) < 12 && Math.abs(r.width - b.w) < 12) return;
      clearTimeout(g.timer); cutUp.delete(el); g.shards.forEach(s => s.remove()); el.classList.remove('was-cut');
    });
    if (!cutUp.size) { clearInterval(watch); watch = 0; }
  }, 100);
}

function find(x, y) {
  const hit = document.elementFromPoint(x, y), t = hit && (hit.closest(PARTS) || hit.closest(TEXT) || hit.closest(LOOSE));
  /* a thing that is already cut is hidden and cannot be hit, so check its box, unless something else lies on top of it */
  for (const el of [...cutUp.keys()].reverse()) {
    const r = el.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    if (t && t.matches(PARTS) && !t.contains(el) && el.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) continue;
    return el;
  }
  return t && !t.closest('.tl, .shard, .blade, dialog') ? t : null;
}

function use(v) {
  on = v; document.documentElement.classList.toggle('razor', v);
  $('tl-razor').setAttribute('aria-pressed', v); $('nudge').hidden = true; store.set('razor', 1);
  if (!v) healAll(); else toast(touchy ? 'Tap anything to cut it. Tap the razor again to stop.' : 'Click anything to cut it. V puts the razor away, Ctrl+Z undoes.');
}

export default function razor() {
  blade = document.createElement('div'); blade.className = 'blade'; blade.innerHTML = '<i></i>' + BLADE;
  if (!touchy) document.body.appendChild(blade);
  $('tl-razor').addEventListener('click', () => use(!on));
  addEventListener('pointermove', e => { if (on && !touchy) blade.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, { passive: true });

  /* while the razor is out, a press cuts and does nothing else */
  const mine = e => on && !e.target.closest('.tl, dialog');
  const block = e => { if (mine(e)) { e.preventDefault(); e.stopPropagation(); } };
  ['mousedown', 'mouseup', 'dblclick'].forEach(n => document.addEventListener(n, block, true));
  let down = null;
  document.addEventListener('pointerdown', e => { if (!mine(e)) return; down = [e.clientX, e.clientY]; if (e.pointerType === 'mouse') e.stopPropagation(); }, true);
  document.addEventListener('click', e => {
    if (!mine(e)) return; block(e);
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 14) return;
    const el = find(e.clientX, e.clientY); if (!el) return;
    const r = el.getBoundingClientRect(); slice(el, (e.clientX - r.left) / r.width); snip();
    session.cuts++; const n = $('tl-count'); n.hidden = false; n.textContent = session.cuts;
  }, true);

  addEventListener('keydown', e => {
    if (typing(e) || $('player').open) return; const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { if (cutUp.size) { e.preventDefault(); healAll(); } return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'c') use(true); else if ((k === 'v' || k === 'escape') && on) use(false);
  });
  addEventListener('resize', healAll);

  /* tell people about it once: when they pause over something worth cutting, never on top of a game they are about to play */
  const nudge = $('nudge'), hide = () => { nudge.hidden = true; };
  $('nudge-x').addEventListener('click', () => { hide(); store.set('razor', 1); });
  $('nudge-go').addEventListener('click', () => use(true));
  if (store.get('razor')) return;
  const spots = ['grid', 'services', 'journey'].map($).filter(Boolean), mid = () => innerHeight * .62;
  const over = () => spots.some(s => { const r = s.getBoundingClientRect(); return r.top < mid() && r.bottom > innerHeight; });
  let wait = 0, shown = false;
  const look = () => {
    clearTimeout(wait); if (on) return;
    if (shown) { if (!nudge.hidden && !over()) hide(); return; }
    wait = setTimeout(() => { if (shown || on || document.hidden || $('player').open || !over()) return; shown = true; nudge.hidden = false; setTimeout(hide, 9000); }, 700);
  };
  addEventListener('scroll', look, { passive: true });
}
