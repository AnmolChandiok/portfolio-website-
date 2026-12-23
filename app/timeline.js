/* The bar at the bottom: the whole page as one edit.
   Every section is a clip. The orange playhead is the scroll position, and it can be dragged.
   A thin green line fills over the parts that have been watched, so there is always something left to finish. */
import { $, $$, clamp, timecode, calm, on, emit, site } from './util.js';
import { tick } from './sound.js';

const LENGTH = 90;   // the page runs for a minute and a half
let clips = [], W = 0, docH = 1, raf = 0, glideId = 0, playing = false;
const seq = $('tl-seq'), head = $('tl-head'), flag = $('tl-flag');

/* time spent and distance covered per section, for the credits at the end */
export const session = { start: Date.now(), cuts: 0, beat: null, curve: false, brand: '', bucket: null, plays: 0 };
export const visits = () => clips.map(c => ({ name: c.name, colors: c.colors, ms: c.ms, seen: c.seen }));
export const watched = () => clips.length ? clips.reduce((a, c) => a + c.seen, 0) / clips.length : 0;

const vh = () => window.innerHeight;
/* one point runs from the top of the page to its very end as the page is scrolled */
const point = () => scrollY * docH / Math.max(1, docH - vh());
const toScroll = p => p * (docH - vh()) / docH;

export function build() {
  const old = new Map(clips.map(c => [c.el, c])), secs = $$('[data-clip]').filter(s => s.offsetParent !== null || s.offsetHeight);
  docH = document.documentElement.scrollHeight; W = seq.clientWidth;
  const box = secs.map(s => { const r = s.getBoundingClientRect(); return { el: s, y0: r.top + scrollY, y1: r.bottom + scrollY }; });
  box.forEach((b, i) => { b.y0 = i ? box[i - 1].y1 : 0; if (i === box.length - 1) b.y1 = docH; });
  const size = box.map(b => Math.pow(b.y1 - b.y0, .72)), gap = W < 520 ? 2 : 3, room = W - gap * (box.length - 1), made = box.map(b => old.get(b.el)?.a || clip(b.el));
  const need = made.map(a => a.firstChild.scrollWidth + 20), roomy = need.reduce((a, v) => a + v, 0) < room * .94, wide = widths(size, room, need.map(v => roomy ? v : 25)); let x = 0;   // every name in full where there is space for all of them
  clips = box.map((b, i) => {
    const o = old.get(b.el) || { ms: 0, seen: 0 }, w = wide[i], colors = (b.el.dataset.colors || b.el.dataset.color || 'sand').split(',');
    const c = { ...b, name: b.el.dataset.clip, x, w, colors, ms: o.ms, seen: o.seen, a: made[i] }; x += w + gap; return c;
  });
  const have = new Set(clips.map(c => c.el));
  old.forEach((c, el) => { if (!have.has(el) && c.a) c.a.remove(); });
  clips.forEach(c => {
    c.a.style.cssText = `left:${c.x.toFixed(1)}px;width:${c.w.toFixed(1)}px;--seen:${c.seen.toFixed(3)};background:${stripes(c.colors)}`;
  });
  clips.forEach(c => { c.a.classList.remove('bare'); }); clips.map(c => c.w < 34 || c.a.firstChild.scrollWidth > c.a.firstChild.clientWidth + 1).forEach((v, i) => clips[i].a.classList.toggle('bare', v));   // a whole word or nothing
  update();
}
function clip(el) {
  const a = document.createElement('a'), colors = (el.dataset.colors || el.dataset.color || 'sand').split(','); a.className = 'tl-clip'; a.href = '#' + el.id; a.draggable = false; a.setAttribute('aria-label', el.dataset.clip);
  a.innerHTML = '<span></span>'; a.firstChild.textContent = el.dataset.clip; a.classList.toggle('striped', colors.length > 1); a.classList.toggle('ends', colors[0] === 'text'); return seq.insertBefore(a, head);
}
/* longer sections get longer clips, but no clip gets smaller than its minimum */
function widths(size, room, min) {
  const w = new Array(size.length); let open = size.map((_, i) => i), left = room;
  for (;;) {
    const k = left / open.reduce((a, i) => a + size[i], 0), small = open.filter(i => size[i] * k < min[i]);
    if (!small.length || small.length === open.length) { open.forEach(i => { w[i] = small.length ? left / open.length : size[i] * k; }); return w; }
    small.forEach(i => { w[i] = min[i]; left -= min[i]; }); open = open.filter(i => !small.includes(i));
  }
}
/* a section made of several kinds of work shows all of their colours, like a nested sequence */
function stripes(cs) {
  if (cs.length === 1) return `var(--${cs[0]})`;
  const s = 100 / cs.length; return `linear-gradient(90deg,${cs.map((c, i) => `var(--${c}) ${(i * s).toFixed(2)}% calc(${((i + 1) * s).toFixed(2)}% - ${i < cs.length - 1 ? 1 : 0}px)${i < cs.length - 1 ? `,var(--panel) calc(${((i + 1) * s).toFixed(2)}% - 1px) ${((i + 1) * s).toFixed(2)}%` : ''}`).join(',')})`;
}

let current = null;
function update() {
  raf = 0; if (!clips.length) return;
  const p = point(), c = clips.find(c => p < c.y1) || clips.at(-1), f = clamp((p - c.y0) / (c.y1 - c.y0));
  const hx = c.x + c.w * f; head.style.transform = `translateX(${hx.toFixed(1)}px)`;
  flag.textContent = W < 520 ? c.name : timecode(p / docH * LENGTH);
  const half = W < 520 ? c.name.length * 4 + 6 : 31; flag.style.setProperty('--nudge', `${(clamp(half - hx, 0, half) - clamp(hx + half - W, 0, half)).toFixed(0)}px`);
  const bottom = scrollY + vh();
  clips.forEach(k => { const s = clamp((bottom - k.y0 - vh() * .25) / Math.max(1, k.y1 - k.y0 - vh() * .25)); if (s > k.seen + .004) { k.seen = s > .97 ? 1 : s; k.a.style.setProperty('--seen', k.seen.toFixed(3)); } });
  if (c !== current) { if (current) { current.a.removeAttribute('aria-current'); tick(); } current = c; c.a.setAttribute('aria-current', 'true'); emit('section', c.el.id); }
}
const queue = () => { if (!raf) raf = requestAnimationFrame(update); };

/* scroll on the site curve; any input from the visitor takes over at once.
   A target given as a function is followed while it moves, because sections on the way can still be loading. */
export function glide(top, dur = 950) {
  cancelAnimationFrame(glideId); stopPlay(); if (calm()) dur = 0;
  const follow = typeof top === 'function', end = () => clamp(follow ? top() : top, 0, document.documentElement.scrollHeight - vh()), y0 = scrollY, t0 = performance.now(); let was = null;
  const run = now => {
    const t = dur ? Math.max(0, now - t0) / dur : 1, y = end(); if (t >= 1 && was != null && Math.abs(scrollY - was) > 2 && now - t0 > dur + 60) return;   // moved by hand
    if (t < 1 || Math.abs(y - scrollY) >= 1) scrollTo(0, y0 + (y - y0) * (t >= 1 ? 1 : site.ease(t)));
    was = scrollY; if (t < 1 || (follow && now - t0 < dur + 1500)) glideId = requestAnimationFrame(run);
  };
  if (dur) glideId = requestAnimationFrame(run); else run(t0);
}
const release = () => { cancelAnimationFrame(glideId); stopPlay(); };

export function goTo(id, jump) {
  const el = id && id !== 'top' ? document.getElementById(id) : document.body; if (!el) return;
  glide(id === 'top' ? 0 : () => el.getBoundingClientRect().top + scrollY - (el.dataset.flush != null ? 0 : 8), jump ? 0 : undefined);
}

/* the play button: sit back, the page scrolls itself */
let playId = 0;
const playBtn = $('tl-play');
function stopPlay() { if (!playing) return; playing = false; cancelAnimationFrame(playId); playBtn.setAttribute('aria-pressed', 'false'); playBtn.setAttribute('aria-label', 'Play the page'); }
function startPlay() {
  playing = true; playBtn.setAttribute('aria-pressed', 'true'); playBtn.setAttribute('aria-label', 'Pause the page');
  if (scrollY >= docH - vh() - 4) scrollTo(0, 0);
  let y = scrollY, t = performance.now(); const speed = docH / LENGTH;
  const run = now => { if (!playing) return; y += speed * Math.min(.05, (now - t) / 1000); t = now; scrollTo(0, y); if (y >= docH - vh()) return stopPlay(); playId = requestAnimationFrame(run); };
  playId = requestAnimationFrame(run);
}

export function timeline() {
  addEventListener('scroll', queue, { passive: true });
  let rz; const re = () => { clearTimeout(rz); rz = setTimeout(build, 120); };
  addEventListener('resize', re); new ResizeObserver(re).observe(document.body);
  addEventListener('wheel', release, { passive: true }); addEventListener('touchstart', e => { if (!e.target.closest('.tl')) release(); }, { passive: true });
  addEventListener('keydown', e => { if (['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', ' '].includes(e.key)) release(); });
  playBtn.addEventListener('click', () => playing ? stopPlay() : startPlay());

  /* drag anywhere on the bar to scrub, or click a clip to jump to its first frame */
  let down = null;
  const to = e => { const b = seq.getBoundingClientRect(), x = clamp(e.clientX - b.left, 0, W), c = clips.find(c => x <= c.x + c.w + 3) || clips.at(-1); scrollTo(0, toScroll(c.y0 + clamp((x - c.x) / c.w) * (c.y1 - c.y0))); };
  seq.addEventListener('pointerdown', e => { if (e.button) return; release(); down = { x: e.clientX, drag: !!e.target.closest('.tl-head') }; seq.setPointerCapture(e.pointerId); });
  seq.addEventListener('pointermove', e => { if (!down) return; if (!down.drag && Math.abs(e.clientX - down.x) > 5) { down.drag = true; } if (down.drag) { seq.classList.add('scrub'); to(e); tick(); } });
  const up = e => {
    if (!down) return; const { drag } = down; down = null; seq.classList.remove('scrub');
    if (!drag && e.type === 'pointerup') { const b = seq.getBoundingClientRect(), x = e.clientX - b.left, c = clips.find(c => x <= c.x + c.w + 3); if (c) goTo(c.el.id); }
  };
  seq.addEventListener('pointerup', up); seq.addEventListener('pointercancel', up);
  seq.addEventListener('click', e => { const a = e.target.closest('.tl-clip'); if (!a) return; e.preventDefault(); if (!e.detail) goTo(a.getAttribute('href').slice(1)); });

  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || a.closest('.tl') || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const id = a.getAttribute('href').slice(1); if (id && id !== 'top' && !document.getElementById(id)) return;
    e.preventDefault(); goTo(id || 'top'); history.replaceState(null, '', id && id !== 'top' ? '#' + id : location.pathname);
  });
  on('goto', id => goTo(id));

  /* time spent in each section, only while the page is actually being looked at */
  let t = performance.now();
  setInterval(() => { const now = performance.now(), d = now - t; t = now; if (!document.hidden && current && d < 2000) current.ms += d; }, 500);
  build(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(build);   // labels are measured, so measure again in the real typeface
}
