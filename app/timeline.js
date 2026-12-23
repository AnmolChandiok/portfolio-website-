/* The bottom edge: the whole page as one edit.
   At rest it is a hairline with one piece per section. The parts already watched are darker and the orange line is the scroll position.
   Go near it, or tap it, and it opens into named clips and a few tools. Drag it to scrub the page.
   This file also turns the page the colour of the shot that is on (data-scene). */
import { $, $$, clamp, calm, on, emit, site } from './util.js';
import { tick } from './sound.js';

const LENGTH = 90;   // played by itself, the page runs for a minute and a half
let clips = [], W = 0, docH = 1, raf = 0, glideId = 0, playing = false;
const TOOLS = 232;   // what the buttons at both ends take when the bar is open on a wide screen
const root = document.documentElement, nav = $('tl'), seq = $('tl-seq'), head = $('tl-head'), flag = $('tl-flag'), small = matchMedia('(max-width:1060px)');   // same width as in app.css

/* time spent and distance covered per section, for the poster at the end */
export const session = { start: Date.now(), cuts: 0, beat: null, curve: false, brand: '', bucket: null, plays: 0 };
export const visits = () => clips.map(c => ({ name: c.name, colors: c.colors, ms: c.ms, seen: c.seen }));
export const watched = () => clips.length ? clips.reduce((a, c) => a + c.seen, 0) / clips.length : 0;

const vh = () => window.innerHeight;
/* one point runs from the top of the page to its very end as the page is scrolled */
const point = () => scrollY * docH / Math.max(1, docH - vh());
const toScroll = p => p * (docH - vh()) / docH;

export function build() {
  const old = new Map(clips.map(c => [c.el, c])), secs = $$('[data-clip]').filter(s => s.offsetHeight);
  docH = root.scrollHeight; W = nav.clientWidth - 2 * parseFloat(getComputedStyle(nav).paddingLeft) - (small.matches ? 0 : TOOLS);
  const box = secs.map(s => { const r = s.getBoundingClientRect(); return { el: s, y0: r.top + scrollY, y1: r.bottom + scrollY }; });
  box.forEach((b, i) => { b.y0 = i ? box[i - 1].y1 : 0; if (i === box.length - 1) b.y1 = docH; });
  const gap = small.matches ? 4 : 6, room = W - gap * (box.length - 1), made = box.map(b => old.get(b.el)?.a || clip(b.el)), label = made.map(a => a.firstChild.offsetWidth + 8);
  const roomy = label.reduce((a, v) => a + v, 0) < room * .96, wide = widths(box.map(b => Math.pow(b.y1 - b.y0, .6)), room, label.map(v => roomy ? v : 16)); let x = 0;   // every name in full where there is space for all of them
  clips = box.map((b, i) => {
    const o = old.get(b.el) || { ms: 0, seen: 0 }, w = wide[i], c = { ...b, name: b.el.dataset.clip, colors: (b.el.dataset.colors || b.el.dataset.color || 'sand').split(','), x: x / W, w: w / W, ms: o.ms, seen: o.seen, a: made[i] }; x += w + gap;
    c.a.style.cssText = `left:${(c.x * 100).toFixed(3)}%;width:${(c.w * 100).toFixed(3)}%;--seen:${c.seen.toFixed(3)}`; c.a.classList.toggle('bare', label[i] - 4 > w); return c;   // a whole name or nothing
  });
  const have = new Set(secs); old.forEach((c, el) => { if (!have.has(el)) c.a.remove(); });
  update();
}
function clip(el) {
  const a = document.createElement('a'); a.className = 'tl-clip'; a.href = '#' + el.id; a.draggable = false; a.setAttribute('aria-label', el.dataset.clip);
  a.innerHTML = '<span></span>'; a.firstChild.textContent = el.dataset.clip; return seq.insertBefore(a, head);
}
/* longer sections get longer clips, but no clip gets smaller than its minimum */
function widths(size, room, min) {
  const w = new Array(size.length); let open = size.map((_, i) => i), left = room;
  for (;;) {
    const k = left / open.reduce((a, i) => a + size[i], 0), tight = open.filter(i => size[i] * k < min[i]);
    if (!tight.length || tight.length === open.length) { open.forEach(i => { w[i] = tight.length ? left / open.length : size[i] * k; }); return w; }
    tight.forEach(i => { w[i] = min[i]; left -= min[i]; }); open = open.filter(i => !tight.includes(i));
  }
}

let current = null;
function update() {
  raf = 0; if (!clips.length) return;
  const p = point(), c = clips.find(c => p < c.y1) || clips.at(-1), at = c.x + c.w * clamp((p - c.y0) / (c.y1 - c.y0)), hx = at * W, half = c.name.length * 4.6 + 14;
  head.style.left = `${(at * 100).toFixed(3)}%`;
  flag.textContent = c.name; flag.style.setProperty('--nudge', `${(clamp(half - hx, 0, half) - clamp(hx + half - W, 0, half)).toFixed(0)}px`);
  const bottom = scrollY + vh();
  clips.forEach(k => { const s = clamp((bottom - k.y0 - vh() * .25) / Math.max(1, k.y1 - k.y0 - vh() * .25)); if (s > k.seen + .004) { k.seen = s > .97 ? 1 : s; k.a.style.setProperty('--seen', k.seen.toFixed(3)); } });
  if (c !== current) { if (current) { current.a.removeAttribute('aria-current'); tick(); } current = c; c.a.setAttribute('aria-current', 'true'); emit('section', c.el.id); }
  light();
}
const queue = () => { if (!raf) raf = requestAnimationFrame(update); };

/* ---- light: the page takes the colour of the shot in the middle of the screen ---- */
const shots = $$('[data-scene]'); let asked = '', lightT = 0, held = null;
function light(now) {
  const y = vh() * .5, el = shots.find(s => { const r = s.getBoundingClientRect(); return r.height && r.top <= y && r.bottom > y; }), want = held ?? (el ? el.dataset.scene : '');
  if (want === asked && !now) return; asked = want; clearTimeout(lightT);
  const set = () => { want ? root.dataset.scene = want : delete root.dataset.scene; tint(); }; now ? set() : lightT = setTimeout(set, 70);
}
/* the browser's own bars follow along */
export const tint = () => { $('theme-color').content = getComputedStyle(root).getPropertyValue('--ground').trim(); };

/* scroll on the site curve; any input from the visitor takes over at once.
   A target given as a function is followed while it moves, because sections on the way can still be loading. */
export function glide(top, dur = 950) {
  cancelAnimationFrame(glideId); stopPlay(); if (calm()) dur = 0;
  const follow = typeof top === 'function', end = () => clamp(follow ? top() : top, 0, root.scrollHeight - vh()), y0 = scrollY, t0 = performance.now(); let was = null;
  const run = now => {
    const t = dur ? Math.max(0, now - t0) / dur : 1, y = end(); if (t >= 1) held = null;
    if (t >= 1 && was != null && Math.abs(scrollY - was) > 2 && now - t0 > dur + 60) return;   // moved by hand
    if (t < 1 || Math.abs(y - scrollY) >= 1) scrollTo(0, y0 + (y - y0) * (t >= 1 ? 1 : site.ease(t)));
    was = scrollY; if (t < 1 || (follow && now - t0 < dur + 1500)) glideId = requestAnimationFrame(run); else queue();
  };
  if (dur) glideId = requestAnimationFrame(run); else run(t0);
}
const release = () => { cancelAnimationFrame(glideId); held = null; stopPlay(); };

export function goTo(id, jump) {
  const el = id && id !== 'top' ? document.getElementById(id) : document.body; if (!el) return;
  const first = el.matches('[data-scene]') ? el : el.dataset.flush != null && el.querySelector(':scope > [data-scene]:first-child'); held = first ? first.dataset.scene : ''; light(jump);
  glide(id === 'top' ? 0 : () => el.getBoundingClientRect().top + scrollY - (el.dataset.flush != null ? 0 : clamp(vh() * .15, 84, 150)), jump ? 0 : undefined);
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

/* open or closed. On a phone it opens into a short menu, so a finger never has to hit an unnamed line. */
let openT = 0, shown = false;
const isOpen = () => nav.classList.contains('up'), menu = () => small.matches && isOpen();
const open = (v, wait = 0) => { clearTimeout(openT); if (v) shown = true; if (v === isOpen()) return; wait ? openT = setTimeout(() => nav.classList.toggle('up', v), wait) : nav.classList.toggle('up', v); };

export function timeline() {
  addEventListener('scroll', queue, { passive: true });
  let rz; const re = () => { clearTimeout(rz); rz = setTimeout(build, 120); };
  addEventListener('resize', re); new ResizeObserver(re).observe(document.body);
  addEventListener('wheel', release, { passive: true }); addEventListener('touchstart', e => { if (!e.target.closest('.tl')) release(); }, { passive: true });
  addEventListener('keydown', e => { if (['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', ' '].includes(e.key)) release(); if (e.key === 'Escape') open(false); });
  playBtn.addEventListener('click', () => playing ? stopPlay() : startPlay());

  nav.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') open(true, 80); });
  nav.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !down) open(false, 320); });
  nav.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) open(true); });
  nav.addEventListener('focusout', e => { if (!nav.contains(e.relatedTarget)) open(false, 200); });
  document.addEventListener('pointerdown', e => { if (!nav.contains(e.target)) open(false); });

  /* drag anywhere on the bar to scrub, or press a clip to jump to its first frame */
  let down = null;
  const at = e => { const b = seq.getBoundingClientRect(), x = clamp((e.clientX - b.left) / b.width); return [x, clips.find(c => x <= c.x + c.w + .003) || clips.at(-1)]; };
  const to = e => { const [x, c] = at(e); scrollTo(0, toScroll(c.y0 + clamp((x - c.x) / c.w) * (c.y1 - c.y0))); };
  seq.addEventListener('pointerdown', e => { if (e.button || menu()) return; release(); down = { x: e.clientX, drag: !!e.target.closest('.tl-head'), open: isOpen() }; seq.setPointerCapture(e.pointerId); });
  seq.addEventListener('pointermove', e => { if (!down) return; if (Math.abs(e.clientX - down.x) > 5) down.drag = down.moved = true; if (down.moved) { seq.classList.add('scrub'); to(e); tick(); } });
  const up = e => {
    if (!down) return; const d = down; down = null; seq.classList.remove('scrub'); if (d.moved) { if (!nav.matches(':hover')) open(false, 320); return; }
    if (e.type !== 'pointerup') return; if (e.pointerType === 'touch' && !d.open) open(true); else if (!d.drag) goTo(at(e)[1].el.id);
  };
  seq.addEventListener('pointerup', up); seq.addEventListener('pointercancel', up);
  seq.addEventListener('click', e => { const a = e.target.closest('.tl-clip'); if (!a) return; e.preventDefault(); if (!e.detail || menu()) { goTo(a.getAttribute('href').slice(1)); if (menu()) open(false); } });

  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || a.closest('.tl') || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const id = a.getAttribute('href').slice(1); if (id && id !== 'top' && !document.getElementById(id)) return;
    e.preventDefault(); goTo(id || 'top'); history.replaceState(null, '', id && id !== 'top' ? '#' + id : location.pathname);
  });
  on('goto', id => goTo(id)); on('light', () => light());

  /* time spent in each section, only while the page is actually being looked at */
  let t = performance.now();
  setInterval(() => { const now = performance.now(), d = now - t; t = now; if (!document.hidden && current && d < 2000) current.ms += d; }, 500);
  /* it shows its names once by itself, as the first section goes by, so visitors know what the line is */
  on('section', id => { if (shown || id === 'intro' || small.matches) return; open(true); open(false, 2400); });

  build(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(build);   // labels are measured, so measure again in the real typeface
}
