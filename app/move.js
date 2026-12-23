/* Motion. The whole screen is one graph editor: a single curve and its two handles.
   The orange dot runs along the curve in time, and the ball on the right moves by exactly that much.
   One button puts the whole website on the visitor's curve. */
import { $, $$, clamp, calm, near, bezier, setCurve, HOUSE_CURVE, on } from './util.js';
import { session } from './timeline.js';
import { tick, ding } from './sound.js';

const START = [.3, 1.36, .5, 1], GO = 1250, HOLD = 480;

export default function move() {
  const graph = $('graph'), row = (cls, tag = 'path') => `<${tag} class="${cls}"/>`;
  graph.innerHTML = `<svg aria-hidden="true">${row('rail')}${row('rail')}${row('arm')}${row('arm')}${row('curve')}${row('ghost', 'circle').repeat(7)}${row('ball', 'circle')}${row('dot', 'circle')}</svg>${['First', 'Second'].map(n => `<button type="button" class="knob" role="slider" aria-label="${n} handle. Arrow keys move it." aria-valuemin="0" aria-valuemax="100"></button>`).join('')}`;
  const svg = graph.firstChild, rails = $$('.rail', svg), arms = $$('.arm', svg), curve = svg.querySelector('.curve'), dot = svg.querySelector('.dot'), ball = svg.querySelector('.ball'), ghosts = $$('.ghost', svg), knobs = $$('.knob', graph);
  let c = START.slice(), f = bezier(...c), used = false, raf = 0, W = 0, H = 0, R = 0, x0 = 0, x1 = 0, y0 = 0, y1 = 0, bx = 0;
  const px = x => x0 + x * (x1 - x0), py = y => y1 - y * (y1 - y0);

  /* the curve gets the width, the ball gets a lane of its own on the right. Room is left above and below for curves that shoot past the end. */
  function size() {
    W = graph.clientWidth; H = graph.clientHeight; if (!W || !H) return; svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    R = clamp(Math.min(W * .052, H * .13), 15, 62); y0 = Math.max(H * .24, R + 10); y1 = H - Math.max(H * .13, R + 4); x0 = 4; bx = W - R; x1 = bx - Math.max(R * 2.1, W * .07); draw();
  }
  function draw() {
    f = bezier(...c); const [a, b, d, e] = c;
    [0, 1].forEach(v => { rails[v].setAttribute('d', `M0 ${py(v)}H${W}`); });
    curve.setAttribute('d', `M${px(0)} ${py(0)}C${px(a)} ${py(b)} ${px(d)} ${py(e)} ${px(1)} ${py(1)}`);
    arms[0].setAttribute('d', `M${px(0)} ${py(0)}L${px(a)} ${py(b)}`); arms[1].setAttribute('d', `M${px(1)} ${py(1)}L${px(d)} ${py(e)}`);
    [[a, b], [d, e]].forEach(([x, y], i) => { knobs[i].style.transform = `translate(${px(x).toFixed(1)}px,${py(y).toFixed(1)}px)`; knobs[i].setAttribute('aria-valuetext', `${Math.round(x * 100)} percent of the time, ${Math.round(y * 100)} percent of the way`); knobs[i].setAttribute('aria-valuenow', Math.round(x * 100)); });
    dot.setAttribute('r', clamp(W * .007, 5, 9)); ball.setAttribute('r', R); ghosts.forEach(g => g.setAttribute('r', R)); if (!raf) show(calm() ? 1 : 0, calm() ? 1 : 0, false);
    if (used) apply(false);
  }
  /* where everything is at time t, with the last few positions of the ball left behind so the spacing can be seen */
  function show(t, v, trail, back) {
    dot.setAttribute('cx', px(t)); dot.setAttribute('cy', py(v)); ball.setAttribute('cx', bx); ball.setAttribute('cy', py(back ? 1 - v : v));
    ghosts.forEach((g, i) => { const u = t - (i + 1) * .035, w = u > 0 && trail ? f(u) : null; g.style.opacity = w == null ? 0 : (.3 - i * .038).toFixed(3); if (w != null) { g.setAttribute('cx', bx); g.setAttribute('cy', py(back ? 1 - w : w)); } });
  }

  /* handles: time can only run forwards, value is free to overshoot */
  const top = () => (y1 - 14) / (y1 - y0), low = () => -(H - y1 - 14) / (y1 - y0), set = (i, x, y) => { c[i * 2] = clamp(x); c[i * 2 + 1] = clamp(y, low(), top()); draw(); tick(); };
  let held = -1; const at = e => { const b = graph.getBoundingClientRect(); return [(e.clientX - b.left - x0) / (x1 - x0), (y1 - (e.clientY - b.top)) / (y1 - y0)]; };
  knobs.forEach((n, i) => {
    n.addEventListener('pointerdown', e => { held = i; n.setPointerCapture(e.pointerId); }); n.addEventListener('pointermove', e => { if (held === i) set(i, ...at(e)); }); ['pointerup', 'pointercancel'].forEach(k => n.addEventListener(k, () => { held = -1; }));
    n.addEventListener('keydown', e => { const d = { ArrowLeft: [-.03, 0], ArrowRight: [.03, 0], ArrowUp: [0, .04], ArrowDown: [0, -.04] }[e.key]; if (d) { e.preventDefault(); set(i, c[i * 2] + d[0], c[i * 2 + 1] + d[1]); } });
  });

  /* the whole site on their curve */
  const text = $('curve-text'), ask = text.textContent;
  function apply(say = true) { setCurve(c.slice()); used = true; session.curve = c.slice(); text.textContent = 'Every hover, jump and reveal on this website now moves on your curve.'; $('curve-use').hidden = true; $('curve-back').hidden = false; if (say) { ding(); $('curve-back').focus({ preventScroll: true }); } }
  $('curve-use').addEventListener('click', () => apply());
  $('curve-back').addEventListener('click', () => { used = false; session.curve = false; setCurve(HOUSE_CURVE); text.textContent = ask; $('curve-back').hidden = true; $('curve-use').hidden = false; $('curve-use').focus({ preventScroll: true }); });

  let t0 = 0, seen = false, moving = !calm();
  const run = now => { raf = 0; if (!seen || !moving) return; const cyc = (now - t0) % ((GO + HOLD) * 2), back = cyc > GO + HOLD, t = clamp((back ? cyc - GO - HOLD : cyc) / GO); show(t, f(t), t < 1, back); raf = requestAnimationFrame(run); };
  const wake = () => { if (!raf && seen && moving) { t0 = performance.now(); raf = requestAnimationFrame(run); } };
  near(graph, v => { seen = v; wake(); }); on('motion', v => { moving = v && !calm(); wake(); });
  size(); new ResizeObserver(size).observe(graph);
}
