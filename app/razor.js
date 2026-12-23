/* The razor. Pick it from the timeline or press C, then cut anything on the page.
   The thing you cut is copied, the copy is sliced where the blade landed, and the pieces drift apart.
   Cut a piece again and it splits again. V, Esc or Ctrl+Z puts everything back. */
import { $, $$, clamp, calm, store, toast, touchy, typing } from './util.js';
import { session } from './timeline.js';
import { snip } from './sound.js';

/* what counts as one thing: whole components first, then loose text and pictures */
const PARTS = '.ltr, .clip, .word, .tab, .btn, .track>span, .jr-clip, .jr-text, .jr-pics>*, .way, .site-card, .deva, .about-pic, figure, .mon, .beats, .graph, .spacing, .lab, #yours-card, .logo, .presets button';
const LOOSE = 'h1, h2, h3, p, li, dt, dd, label, img, a, span';
const cutUp = new Map();   // element -> { cuts, shards, timer }
let on = false, blade = null;

function slice(el, atX) {
  const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 6) return;
  const g = cutUp.get(el) || { cuts: [], shards: [] }; g.cuts.push(clamp(atX, .02, .98)); g.cuts.sort((a, b) => a - b);
  const W = r.width, H = r.height, X = r.left + scrollX, Y = r.top + scrollY, edges = [0, ...g.cuts, 1], n = edges.length - 1, spread = Math.min(26, 9 + W * .012), was = g.shards.map(s => s._to || '');
  g.shards.forEach(s => s.remove()); g.shards = [];
  for (let i = 0; i < n; i++) {
    const c = el.cloneNode(true); c.classList.add('shard'); c.classList.remove('was-cut'); c.removeAttribute('id'); $$('[id]', c).forEach(x => x.removeAttribute('id')); c.setAttribute('aria-hidden', 'true'); c.inert = true;
    // canvases do not copy their pixels
    const from = el.matches('canvas') ? [el] : $$('canvas', el), to = c.matches('canvas') ? [c] : $$('canvas', c); from.forEach((f, k) => { try { to[k].getContext('2d').drawImage(f, 0, 0); } catch (e) {} });
    const cs = getComputedStyle(el); Object.assign(c.style, { left: X + 'px', top: Y + 'px', width: W + 'px', height: H + 'px', maxWidth: 'none', color: cs.color, font: cs.font, fontStretch: cs.fontStretch, letterSpacing: cs.letterSpacing, textAlign: cs.textAlign, clipPath: `inset(-12% ${(100 - edges[i + 1] * 100).toFixed(3)}% -12% ${(edges[i] * 100).toFixed(3)}%)`, transform: was[Math.min(i, was.length - 1)] || 'none' });
    $$('*', el).slice(0, 60).forEach((src, k) => { const dst = $$('*', c)[k]; if (dst && dst.style) { const s = getComputedStyle(src); if (/^(rgb|color)/.test(s.color)) dst.style.color = s.color; if (s.fill && s.fill !== 'none' && dst.tagName !== 'path') dst.style.fill = s.fill; } });
    const off = (i - (n - 1) / 2) * spread, up = ((i % 2) ? 1 : -1) * Math.min(9, H * .05), rot = (i - (n - 1) / 2) * (W > 700 ? .25 : 1.1) * (H > 260 ? .5 : 1);
    c._to = `translate(${off.toFixed(1)}px,${up.toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`; document.body.appendChild(c); g.shards.push(c); void c.offsetWidth; c.style.transform = c._to;
  }
  el.classList.add('was-cut'); cutUp.set(el, g); clearTimeout(g.timer); g.timer = setTimeout(() => heal(el), 7000);
  const s = document.createElement('div'); s.className = 'slash'; Object.assign(s.style, { left: X + W * atX + 'px', top: Y - 24 + 'px', height: H + 48 + 'px' }); document.body.appendChild(s); setTimeout(() => s.remove(), 450);
}
function heal(el) {
  const g = cutUp.get(el); if (!g) return; clearTimeout(g.timer); cutUp.delete(el); g.shards.forEach(s => { s.style.transform = 'none'; });
  setTimeout(() => { g.shards.forEach(s => s.remove()); if (!cutUp.has(el)) el.classList.remove('was-cut'); }, calm() ? 0 : 480);
}
const healAll = () => [...cutUp.keys()].forEach(heal);

function find(x, y) {
  // an already cut thing is hidden, so look for its box first
  for (const [el] of cutUp) { const r = el.getBoundingClientRect(); if (x > r.left && x < r.right && y > r.top && y < r.bottom) return el; }
  const hit = document.elementFromPoint(x, y); if (!hit) return null; const t = hit.closest(PARTS) || hit.closest(LOOSE); return t && !t.closest('.tl, .shard, .blade, dialog') ? t : null;
}
function use(v) {
  on = v; document.documentElement.classList.toggle('razor', v); $('tl-razor').setAttribute('aria-pressed', v); $('nudge').hidden = true; store.set('razor', 1);
  if (v) toast(touchy ? 'Tap anything to cut it. Tap the razor again to stop.' : 'Click anything to cut it. V puts the razor away, Ctrl+Z undoes.');
}

export default function razor() {
  blade = document.createElement('div'); blade.className = 'blade'; blade.innerHTML = '<i></i><svg viewBox="0 0 24 24" fill="#fff" stroke="#121214" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.4 14.4 3.2l3.7 6.8L6.7 16.2z"/><path d="M11 13.9l3 8" stroke-linecap="round" fill="none"/></svg>'; if (!touchy) document.body.appendChild(blade);
  $('tl-razor').addEventListener('click', () => use(!on));
  addEventListener('pointermove', e => { if (on && !touchy) blade.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, { passive: true });

  /* while the razor is out, a press cuts and does nothing else */
  const block = e => { if (on && !e.target.closest('.tl, dialog')) { e.preventDefault(); e.stopPropagation(); } };
  ['mousedown', 'mouseup', 'dblclick'].forEach(n => document.addEventListener(n, block, true));
  let down = null; document.addEventListener('pointerdown', e => { if (!on || e.target.closest('.tl, dialog')) return; down = [e.clientX, e.clientY]; if (e.pointerType === 'mouse') e.stopPropagation(); }, true);
  document.addEventListener('click', e => {
    if (!on || e.target.closest('.tl, dialog')) return; e.preventDefault(); e.stopPropagation(); if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 14) return;
    const el = find(e.clientX, e.clientY); if (!el) return; const r = el.getBoundingClientRect(); slice(el, (e.clientX - r.left) / r.width); snip();
    session.cuts++; const n = $('tl-count'); n.hidden = false; n.textContent = session.cuts;
  }, true);
  addEventListener('keydown', e => {
    if (typing(e) || $('player').open) return; const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { if (cutUp.size) { e.preventDefault(); healAll(); } return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'c') use(true); else if ((k === 'v' || k === 'escape') && on) { use(false); healAll(); }
  });
  addEventListener('resize', healAll);

  /* tell people about it once, after they have had a look around */
  $('nudge-x').addEventListener('click', () => { $('nudge').hidden = true; store.set('razor', 1); });
  $('nudge-go').addEventListener('click', () => use(true));
  if (!store.get('razor')) { let shown = false; addEventListener('scroll', () => { if (!shown && !on && scrollY > innerHeight * 1.15) { shown = true; $('nudge').hidden = false; setTimeout(() => { $('nudge').hidden = true; }, 9000); } }, { passive: true }); }
}
