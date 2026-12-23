/* Stretchy type.
   Every capital is stored at five widths. Any width in between is a straight blend of the two nearest,
   so a letter can fill whatever box it is given, the way a clip fills whatever length you trim it to. */
import G from './glyphs.js';
import { clamp, ticker } from './util.js';

const COST = { M: 1, L: 1, Q: 2, C: 3, Z: 0 };

export const has = ch => ch in G;
/* how wide a letter wants to be next to its neighbours */
export const natural = ch => (G[ch] || G.X).w[2] / 1000;

/* the narrowest a letter can go, as a share of its height, before it stops looking like itself */
export const slimmest = ch => { const w = (G[ch] || G.X).w; return (w[0] - (w[1] - w[0]) * .28) / 1000; };

/* and the widest it can be stretched */
export const widest = ch => { const w = (G[ch] || G.X).w, n = w.length; return (w[n - 1] + (w[n - 1] - w[n - 2]) * .5) / 1000; };

/* Outline of one letter drawn to fill w x h pixels (h = cap height).
   Returns the path, where its ink starts and ends, and for an O the box of its counter. */
export function letter(ch, w, h) {
  const g = G[ch]; if (!g || w <= 0 || h <= 0) return { d: '', x: 0, w: 0, k: null };
  const s = h / 1000, want = w / s, W = g.w, n = W.length;
  let i = 0; while (i < n - 2 && want > W[i + 1]) i++;
  const span = W[i + 1] - W[i];
  const t = Math.abs(span) < 2 ? .5 : clamp((want - W[i]) / span, i ? 0 : -.35, i === n - 2 ? 1.5 : 1);
  const a = g.p[i], b = g.p[i + 1], ink = (W[i] + span * t) * s, x0 = (w - ink) / 2;
  let d = '', j = 0;
  for (const c of g.o) {
    d += c;
    for (let m = COST[c]; m--; j += 2) {
      d += (x0 + (a[j] + (b[j] - a[j]) * t) * s).toFixed(1) + ' ' + (h - (a[j + 1] + (b[j + 1] - a[j + 1]) * t) * s).toFixed(1) + ' ';
    }
  }
  let k = null;
  if (g.k) { const p = g.k[i], q = g.k[i + 1], v = m => p[m] + (q[m] - p[m]) * t; k = [x0 + v(0) * s, h - v(3) * s, x0 + v(2) * s, h - v(1) * s]; }
  return { d, x: x0, w: ink, k };
}

/* Shares W between letters: each gets its natural width, scaled so the row is exactly full. */
export function share(word, W, gap, bias) {
  const n = [...word].map((c, i) => natural(c) * (bias ? bias[i] : 1));
  const floor = Math.max(...n) * .36, w = n.map(v => Math.max(v, floor));
  const k = (W - gap * (w.length - 1)) / w.reduce((a, b) => a + b, 0);
  let x = 0; return w.map(v => { const r = { x, w: v * k }; x += r.w + gap; return r; });
}

const NS = 'http://www.w3.org/2000/svg';

/* A word that fills its element edge to edge. Letters trade width between them: raise one weight and the rest give way.
   Any O can carry a screen: its counter becomes a window on whatever element you hand it. */
export class Word {
  constructor(el, word, { screens = false } = {}) {
    this.el = el; this.word = [...word.toUpperCase()].filter(has).join('');
    this.weight = [...this.word].map(() => 1);
    this.keys = [...this.word].map(c => (screens && c === 'O') ? 'o' : c);
    this.shift = [...this.word].map(() => [0, 0]);
    this.svg = document.createElementNS(NS, 'svg'); this.svg.setAttribute('aria-hidden', 'true');
    this.paths = this.keys.map(() => { const p = document.createElementNS(NS, 'path'); this.svg.appendChild(p); return p; });
    this.screens = this.keys.map(k => { if (k !== 'o') return null; const s = document.createElement('span'); s.className = 'o-screen'; el.appendChild(s); return s; });
    el.appendChild(this.svg); el.classList.add('is-type');
    this.goal = this.weight.slice();
    this.wake = ticker(() => {
      let live = false;
      this.weight.forEach((w, i) => { const d = this.goal[i] - w; if (Math.abs(d) > .004) { this.weight[i] = w + d * .16; live = true; } else this.weight[i] = this.goal[i]; });
      this.draw(); return live;
    });
    this.measure(); this.draw();
    new ResizeObserver(() => { this.measure(); this.draw(); }).observe(el);
  }
  /* no letter is asked to be wider than it can go; what is left over goes to the others */
  fit(box, W, H, gap) {
    const max = this.keys.map(k => widest(k) * H), stuck = box.map(() => false);
    for (let n = 0; n < 4; n++) {
      let spare = 0; box.forEach((b, i) => { if (b.w > max[i]) { spare += b.w - max[i]; b.w = max[i]; stuck[i] = true; } });
      const free = box.filter((_, i) => !stuck[i]), sum = free.reduce((a, b) => a + b.w, 0); if (spare < 1 || !free.length) break;
      free.forEach(b => { b.w += spare * b.w / sum; });
    }
    let x = 0; box.forEach(b => { b.x = x; x += b.w + gap; }); return box;
  }
  /* ease the letters towards new shares of the width */
  lean(goal) { this.goal = goal; this.wake(); }
  measure() { this.W = this.el.clientWidth; this.H = this.el.clientHeight; this.gap = Math.max(2, this.W * .006); }
  draw() {
    const { W, H, gap } = this; if (!W || !H) return;
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`); this.svg.setAttribute('width', W); this.svg.setAttribute('height', H);
    this.box = this.fit(share(this.word, W, gap, this.weight), W, H, gap);
    this.box.forEach((b, i) => {
      const g = letter(this.keys[i], b.w, H), [dx, dy] = this.shift[i];
      this.paths[i].setAttribute('d', g.d); this.paths[i].setAttribute('transform', `translate(${(b.x + dx).toFixed(1)},${dy.toFixed(1)})`);
      const s = this.screens[i];
      if (s && g.k) { s.style.cssText = `left:${(b.x + dx + g.k[0] - 1).toFixed(1)}px;top:${(g.k[1] - 1 + dy).toFixed(1)}px;width:${(g.k[2] - g.k[0] + 2).toFixed(1)}px;height:${(g.k[3] - g.k[1] + 2).toFixed(1)}px`; }
    });
  }
}

/* Same letters on a canvas, for the bucket label and the share image. Characters outside A-Z fall back to a system font. */
export function drawWord(ctx, word, x, y, W, H, { gap = W * .012, fill = '#121214', blocks = null, radius = 10, inset = 0 } = {}) {
  const chars = [...word.toUpperCase()].filter(c => c.trim());
  if (!chars.length) return;
  const known = chars.map(c => has(c) ? c : 'X');
  share(known.join(''), W, gap).forEach((b, i) => {
    ctx.save(); ctx.translate(x + b.x, y);
    if (blocks) { ctx.fillStyle = blocks[i % blocks.length]; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 0, b.w, H, radius) : ctx.rect(0, 0, b.w, H); ctx.fill(); }
    const px = blocks ? Math.min(inset, b.w * .09) : 0, py = blocks ? inset : 0;
    ctx.translate(px, py); ctx.fillStyle = fill;
    if (has(chars[i])) ctx.fill(new Path2D(letter(chars[i], b.w - 2 * px, H - 2 * py).d));
    else {
      const h = H - 2 * py; ctx.font = `800 ${h}px "Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", system-ui, sans-serif`;
      const m = ctx.measureText(chars[i]), w = m.width || 1; ctx.scale((b.w - 2 * px) / w, 1); ctx.textBaseline = 'alphabetic'; ctx.fillText(chars[i], 0, h * .86);
    }
    ctx.restore();
  });
}
