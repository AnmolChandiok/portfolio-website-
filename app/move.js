/* Motion. A graph editor like the one in After Effects: two handles, one curve.
   The dots are the spacing chart animators draw by hand. One button puts the whole website on the visitor's curve. */
import { $, $$, clamp, calm, near, bezier, setCurve, site, HOUSE_CURVE, toast, on } from './util.js';
import { D, strip } from './data.js';
import { Word } from './type.js';
import { session } from './timeline.js';
import { tick, ding } from './sound.js';

const PRESETS = [['Linear', [.33, .33, .67, .67]], ['Easy ease', [.42, 0, .58, 1]], ['Snap', [.9, 0, .1, 1]], ['Overshoot', [.3, 1.42, .5, 1]], ['Wind-up', [.6, -.4, .3, 1.36]]];
const S = 200, M = 54, B = S - 2 * M;   // the drawing is 200 x 200 with room around the curve for overshoot
const px = x => M + x * B, py = y => S - M - y * B;

export default function move() {
  const graph = $('graph'), spacing = $('spacing'), word = new Word($('move-word'), 'Move', { screens: true });
  let c = PRESETS[3][1].slice(), f = bezier(...c), used = false, raf = 0;

  /* the O plays motion work */
  const films = D.videos.filter(v => /motion/i.test(v.category) && v.ar > 1), screen = word.screens.find(Boolean), list = films.length ? films : D.videos.slice(0, 3);
  screen.innerHTML = list.map(v => strip(v, { eager: true })).join(''); const st = [...screen.children]; let k = 0;
  const cut = () => { if (!list.length) return; const j = k % list.length, g = Math.floor(k / list.length) % list[j].n; st.forEach((e, q) => { e.style.visibility = q === j ? 'visible' : 'hidden'; }); st[j].style.setProperty('--f', g); k++; }; cut();

  graph.innerHTML = `<svg viewBox="0 0 ${S} ${S}"><g>${[0, .25, .5, .75, 1].map(v => `<path class="grid-line" d="M${px(v)} ${py(0)}V${py(1)}M${px(0)} ${py(v)}H${px(1)}"/>`).join('')}</g>
    <path class="arm"/><path class="arm"/><path class="curve"/><circle class="dot" r="3.4"/><rect class="key" width="8" height="8"/><rect class="key" width="8" height="8"/>
    <circle class="knob" r="7.5" tabindex="0" role="slider" aria-label="First handle. Arrow keys move it."/><circle class="knob" r="7.5" tabindex="0" role="slider" aria-label="Second handle. Arrow keys move it."/></svg>`;
  const svg = graph.firstChild, arms = $$('.arm', svg), curve = svg.querySelector('.curve'), dot = svg.querySelector('.dot'), knobs = $$('.knob', svg);
  $$('.key', svg).forEach((r, i) => { r.setAttribute('transform', `translate(${px(i)},${py(i)}) rotate(45) translate(-4,-4)`); });
  const FRAMES = 21; spacing.innerHTML = Array.from({ length: FRAMES }, () => '<i></i>').join('') + '<b></b>'; const dots = $$('i', spacing), ball = spacing.querySelector('b');

  $('presets').innerHTML = PRESETS.map(([n], i) => `<button type="button" data-i="${i}">${n}</button>`).join('');
  const where = v => 9 + v * 82;   // percent across the strip, leaving room for curves that shoot past the end
  function draw() {
    f = bezier(...c); const [x1, y1, x2, y2] = c;
    curve.setAttribute('d', `M${px(0)} ${py(0)}C${px(x1)} ${py(y1)} ${px(x2)} ${py(y2)} ${px(1)} ${py(1)}`);
    arms[0].setAttribute('d', `M${px(0)} ${py(0)}L${px(x1)} ${py(y1)}`); arms[1].setAttribute('d', `M${px(1)} ${py(1)}L${px(x2)} ${py(y2)}`);
    [[x1, y1], [x2, y2]].forEach(([x, y], i) => { knobs[i].setAttribute('cx', px(x)); knobs[i].setAttribute('cy', py(y)); knobs[i].setAttribute('aria-valuetext', `${x.toFixed(2)}, ${y.toFixed(2)}`); knobs[i].setAttribute('aria-valuenow', Math.round(x * 100)); });
    dots.forEach((d, i) => { d.style.left = where(f(i / (FRAMES - 1))) + '%'; });
    $$('button', $('presets')).forEach((b, i) => b.setAttribute('aria-pressed', PRESETS[i][1].every((v, j) => Math.abs(v - c[j]) < .005)));
    if (!raf) { const e = calm() ? 1 : 0; ball.style.left = where(e) + '%'; dot.setAttribute('cx', px(e)); dot.setAttribute('cy', py(e)); }   // at rest, the ball waits at the start
    if (used) apply(false);
  }

  /* handles: time can only run forwards, value is free to overshoot */
  const set = (i, x, y) => { c[i * 2] = clamp(x); c[i * 2 + 1] = clamp(y, -.44, 1.44); draw(); tick(); };
  let held = -1; const at = e => { const b = svg.getBoundingClientRect(); return [((e.clientX - b.left) / b.width * S - M) / B, (S - M - (e.clientY - b.top) / b.height * S) / B]; };
  graph.addEventListener('pointerdown', e => { const [x, y] = at(e); held = Math.hypot(x - c[0], y - c[1]) <= Math.hypot(x - c[2], y - c[3]) ? 0 : 1; graph.setPointerCapture(e.pointerId); set(held, x, y); });
  graph.addEventListener('pointermove', e => { if (held >= 0) set(held, ...at(e)); });
  ['pointerup', 'pointercancel'].forEach(n => graph.addEventListener(n, () => { held = -1; }));
  knobs.forEach((n, i) => n.addEventListener('keydown', e => { const d = { ArrowLeft: [-.03, 0], ArrowRight: [.03, 0], ArrowUp: [0, .03], ArrowDown: [0, -.03] }[e.key]; if (d) { e.preventDefault(); set(i, c[i * 2] + d[0], c[i * 2 + 1] + d[1]); } }));
  $('presets').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { c = PRESETS[+b.dataset.i][1].slice(); draw(); t0 = performance.now(); tick(); } });

  /* the whole site on their curve */
  function apply(say = true) { setCurve(c.slice()); used = true; session.curve = c.slice(); $('curve-use').textContent = 'The site is on your curve'; $('curve-back').hidden = false; if (say) { ding(); toast('Every hover, jump and reveal now moves on your curve'); } }
  $('curve-use').addEventListener('click', () => apply());
  $('curve-back').addEventListener('click', () => { used = false; session.curve = false; setCurve(HOUSE_CURVE); $('curve-use').textContent = 'Run the site on it'; $('curve-back').hidden = true; });

  /* one loop drives the ball, the dot on the graph, and the widths of the letters */
  let t0 = 0, seen = false, moving = !calm(), last = 0; const n = word.word.length, HOLD = 380, GO = 1150;
  const run = now => {
    raf = 0; if (!seen) return; const cyc = (now - t0) % ((GO + HOLD) * 2), back = cyc > GO + HOLD, t = clamp((back ? cyc - GO - HOLD : cyc) / GO), v = f(t), p = back ? 1 - v : v;
    ball.style.left = where(p) + '%'; dot.setAttribute('cx', px(t)); dot.setAttribute('cy', py(v));
    word.weight = [...word.word].map((_, i) => { const near = clamp(1 - Math.abs(p * (n - 1) - i), -.35, 1.4); return .62 + 1.25 * near; }); word.draw();
    if (now - last > 520) { last = now; cut(); }
    if (moving) raf = requestAnimationFrame(run);
  };
  const wake = () => { if (!raf && seen) { t0 = performance.now(); raf = requestAnimationFrame(run); } };
  near($('motion'), v => { seen = v; if (v) wake(); }); on('motion', v => { moving = v && !calm(); if (moving) wake(); });
  draw();
}
