/* Small shared helpers. No dependencies. */

export const $ = id => document.getElementById(id);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const pad2 = n => String(Math.floor(n)).padStart(2, '0');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Visitors who ask their device for less motion get the finished states, not the journey there. */
const mq = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => mq.matches;
export const touchy = matchMedia('(hover: none)').matches;

/* seconds -> 00:01:24:07 at 24 frames a second */
export const timecode = (s, hours = false) => {
  s = Math.max(0, s);
  const tc = `${pad2(s / 60 % 60)}:${pad2(s % 60)}:${pad2(s * 24 % 24)}`;
  return hours ? `${pad2(s / 3600)}:${tc}` : tc;
};

/* tiny event bus so the sections do not need to know about each other */
const bus = new EventTarget();
export const on = (name, fn) => bus.addEventListener(name, e => fn(e.detail));
export const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));

/* cubic-bezier(x1, y1, x2, y2) as a function of time */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const fx = t => ((ax * t + bx) * t + cx) * t, fy = t => ((ay * t + by) * t + cy) * t;
  const dx = t => (3 * ax * t + 2 * bx) * t + cx;
  return x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) { const d = dx(t); if (Math.abs(d) < 1e-5) break; t -= (fx(t) - x) / d; }
    if (!(t >= 0 && t <= 1) || Math.abs(fx(t) - x) > 1e-3) { let a = 0, b = 1; for (let i = 0; i < 22; i++) { t = (a + b) / 2; fx(t) < x ? a = t : b = t; } }
    return fy(t);
  };
}

/* The one easing curve the whole site moves on. The Move section lets visitors replace it. */
export const HOUSE_CURVE = [.2, .8, .2, 1];
export const site = { curve: HOUSE_CURVE, ease: bezier(...HOUSE_CURVE) };
export function setCurve(c) {
  site.curve = c; site.ease = bezier(...c);
  document.documentElement.style.setProperty('--ease', `cubic-bezier(${c.map(v => +v.toFixed(3)).join(',')})`);
  emit('curve', c);
}

/* A number that travels to its target on the site curve and can be redirected mid-way. */
export class Tween {
  constructor(v = 0, dur = 620) { this.v = this.a = this.b = v; this.t0 = -1e9; this.dur = dur; }
  to(b, dur) { if (b === this.b) return this; this.a = this.v; this.b = b; this.t0 = performance.now(); if (dur) this.dur = dur; return this; }
  set(v) { this.v = this.a = this.b = v; return this; }
  step(now) {
    if (this.v === this.b && now - this.t0 >= this.dur) return false;
    const t = calm() ? 1 : (now - this.t0) / this.dur;
    this.v = t >= 1 ? this.b : this.a + (this.b - this.a) * site.ease(t);
    return t < 1;
  }
}

/* requestAnimationFrame that sleeps when nothing moves. fn returns true to keep going. */
export function ticker(fn) {
  let id = 0;
  const run = now => { id = 0; if (fn(now)) wake(); };
  const wake = () => { if (!id) id = requestAnimationFrame(run); };
  return wake;
}

/* call fn(true/false) as an element comes near or leaves */
export function near(el, fn, margin = '0px') {
  const io = new IntersectionObserver(es => es.forEach(e => fn(e.isIntersecting, e)), { rootMargin: margin });
  io.observe(el); return io;
}
export const once = (el, fn, margin = '0px') => { const io = near(el, v => { if (v) { io.disconnect(); fn(); } }, margin); return io; };

let toastT;
export function toast(msg) {
  const t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
}

/* is the razor out? then things hold still so they can be cut */
export const cutting = () => document.documentElement.classList.contains('razor');

/* is the visitor typing into a field? */
export const typing = e => !!(e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]'));

export const store = {
  get(k, d) { try { const v = localStorage.getItem('ac.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ac.' + k, JSON.stringify(v)); } catch (e) {} }
};
