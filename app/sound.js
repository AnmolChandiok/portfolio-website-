/* Sound. Off until the visitor turns it on. Everything is synthesised, so there is nothing to download. */
import { on, emit } from './util.js';

let ctx = null, out = null, enabled = false, last = 0;

export function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 6; out.attack.value = .002; out.release.value = .12;
    const g = ctx.createGain(); g.gain.value = .85; out.connect(g).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return { ctx, out };
}
export const soundOn = () => enabled;
export function setSound(v) { enabled = v; if (v) { audio(); ding(); } emit('sound', v); }

const buffers = new WeakMap();
export function noise(c = ctx) {
  const ctx = c; let noiseBuf = buffers.get(ctx);
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); buffers.set(ctx, noiseBuf); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; return n;
}
const env = (t, a, v, d) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; };

/* two blades: a short bright scrape, then a click */
export function snip(force) {
  if (!enabled && !force) return; const { ctx, out } = audio(), t = ctx.currentTime;
  const n = noise(), f = ctx.createBiquadFilter(), g = env(t, .012, .32, .05); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(7600, t + .06);
  n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + .09);
  const o = ctx.createOscillator(), h = env(t + .055, .001, .3, .035); o.type = 'square'; o.frequency.value = 1900; o.connect(h).connect(out); o.start(t + .055); o.stop(t + .1);
}
/* one frame going past */
export function tick() {
  if (!enabled) return; const now = performance.now(); if (now - last < 34) return; last = now;
  const { ctx, out } = audio(), t = ctx.currentTime, o = ctx.createOscillator(), g = env(t, .001, .07, .022);
  o.type = 'triangle'; o.frequency.value = 1300; o.connect(g).connect(out); o.start(t); o.stop(t + .03);
}
export function ding() {
  if (!enabled) return; const { ctx, out } = audio(), t = ctx.currentTime;
  [[660, 0], [990, .09]].forEach(([f, d]) => { const o = ctx.createOscillator(), g = env(t + d, .004, .16, .22); o.type = 'sine'; o.frequency.value = f; o.connect(g).connect(out); o.start(t + d); o.stop(t + d + .3); });
}
on('tick', tick);
