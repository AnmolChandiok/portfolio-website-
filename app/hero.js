/* The name. Two rows of clips, one letter each, and every letter holds a real project.
   Slide across it and the clip under the playhead opens while the other letters give up their width.
   Top row prefers landscape films, bottom row prefers vertical ones, and both O's are screens that never stop playing. */
import { $, Tween, ticker, clamp, calm, touchy, near, esc, emit, on } from './util.js';
import { letter, natural, slimmest } from './type.js';
import { D, LABELS, featured, strip, sharpen } from './data.js';

const NS = 'http://www.w3.org/2000/svg';

/* Give each letter a project. Neighbours never share a colour if it can be helped. */
function cast(words) {
  const pool = featured(), pack = D.services.find(s => s.pack), out = [];
  words.forEach((word, r) => {
    let last = '';
    [...word].forEach(ch => {
      if (pack && r === 0 && ch === 'O' && !out.some(o => o.item.pack)) { out.push({ ch, word: r, item: { pack: true, short: 'Ortho Track bucket', category: pack.name, label: pack.label, ar: 1.35 } }); last = pack.label; return; }
      const wide = v => r === 0 ? v.ar >= 1 : v.ar < 1;
      const pick = pool.find(v => wide(v) && v.label !== last) || pool.find(v => wide(v)) || pool.find(v => v.label !== last) || pool[0];
      if (pick) pool.splice(pool.indexOf(pick), 1);
      const item = pick || D.videos[out.length % (D.videos.length || 1)] || { blank: true, short: '', category: '', label: LABELS[out.length % 5], ar: 1.5, n: 1 };   // no videos published yet
      out.push({ ch, word: r, item }); last = item.label;
    });
  });
  return out;
}

export function hero({ play }) {
  const root = $('name'), brand = (D.content.nav && D.content.nav.brand || 'Anmol Chandiok').toUpperCase().replace(/[^A-Z0-9 ]/g, '');
  const words = brand.split(' ').filter(Boolean).slice(0, 3), L = cast(words);
  const head = document.createElement('span'); head.className = 'name-head'; head.setAttribute('aria-hidden', 'true');

  L.forEach((l, i) => {
    const el = l.el = document.createElement('button'); el.type = 'button'; el.className = 'ltr'; el.tabIndex = i ? -1 : 0;
    el.style.setProperty('--c', `var(--${l.item.label})`);
    el.innerHTML = `<span class="ltr-name"><b>${esc(l.item.short)}</b><i>${esc(l.item.category)}</i></span><span class="vh">${l.item.pack ? 'See it in 3D' : 'Play the film'}</span>${l.ch === 'O' ? '<span class="o-screen"></span>' : ''}<svg aria-hidden="true"><path/></svg><span class="ltr-pane frame" aria-hidden="true">${
      l.item.pack ? '<span class="strip" style="--n:1;--ar:1.08"><img src="/packaging/ortho-track/poster.webp" alt=""></span>' : strip(l.item, { eager: true })}<span class="ltr-go">${l.item.pack ? 'See it in 3D' : 'Play'}</span></span>`;
    l.path = el.querySelector('path'); l.pane = el.querySelector('.ltr-pane'); l.screen = el.querySelector('.o-screen');
    l.open = new Tween(0, 640); l.grow = new Tween(calm() ? 1 : 0, 760); l.f = -1;
    root.appendChild(el);
  });
  root.appendChild(head);

  /* ---- geometry ---- */
  let W = 0, H = 0, gap = 5, small = false, rows = [], active = -1, headX = new Tween(0, 640);
  function measure() {
    W = root.clientWidth; H = root.clientHeight; small = W < 700; gap = small ? 4 : 5;
    const old = rows; rows = [];
    words.forEach((word, w) => {
      const ids = L.map((l, i) => i).filter(i => L[i].word === w);
      const cut = (small || W / H < 1.12) && ids.length > 5 ? Math.ceil(ids.length / 2) : ids.length;   // three rows on phones and upright tablets
      for (let k = 0; k < ids.length; k += cut) rows.push({ ids: ids.slice(k, k + cut), tall: old[rows.length] ? old[rows.length].tall : new Tween(1, 700) });
    });
    // resting widths: natural proportions, with the O's nudged so their screens read as 16:9 and 9:16
    const h = (H - gap * (rows.length - 1)) / rows.length;
    rows.forEach((r, k) => {
      const capH = h - top() - bottom(), n = r.ids.map(i => natural(L[i].ch)), mx = Math.max(...n);
      r.w = n.map(v => Math.max(v, mx * .36));
      const o = r.ids.findIndex(i => L[i].ch === 'O');
      if (o >= 0) { const sum = r.w.reduce((a, b) => a + b), now = W * r.w[o] / sum, want = capH * (k ? .66 : 1.46) + 2 * side(now); r.w[o] *= clamp(want / now, .92, 1.75); }
      const sum = r.w.reduce((a, b) => a + b); let x = 0;
      r.rest = r.w.map(v => { const w = (W - gap * (r.w.length - 1)) * v / sum, b = [x, x + w]; x += w + gap; return b; });
    });
  }
  const top = () => small ? 7 : 27, bottom = () => small ? 7 : 11, side = w => Math.min(w * .075, small ? 7 : 15);

  function draw() {
    const sum = rows.reduce((a, r) => a + r.tall.v, 0), room = H - gap * (rows.length - 1); let y = 0;
    rows.forEach(r => {
      const h = room * r.tall.v / sum, t = top(), b = bottom(), capH = Math.max(8, h - t - b), n = r.ids.length;
      const grow = r.ids.map(i => Math.max(L[i].grow.v, 0));
      let panes = 0, gaps = 0;
      r.ids.forEach((id, k) => {
        const l = L[id], full = Math.min(capH * l.item.ar, W * (small ? .47 : .42)), e = Math.max(0, l.open.v);
        l.pw = Math.min(full * e, W * .62); panes += l.pw + (e ? (small ? 6 : 10) * Math.min(e, 1) : 0); if (k) gaps += gap * Math.min(1, grow[k] * 4);
      });
      const weights = r.w.map((v, k) => v * grow[k]), total = weights.reduce((a, v) => a + v, 0) || 1, avail = Math.max(40, W - gaps - panes); let x = 0;
      // when a row is squeezed past what the letters can take, all of them shrink together and stay on one baseline
      let fit = capH; r.ids.forEach((id, k) => { const lw = avail * weights[k] / total; if (grow[k] > .6) fit = Math.min(fit, (lw - 2 * side(lw)) / slimmest(L[id].ch === 'O' ? 'o' : L[id].ch)); }); fit = Math.max(fit, capH * .3);
      r.ids.forEach((id, k) => {
        const l = L[id], lw = avail * weights[k] / total, e = Math.max(0, l.open.v), w = lw + l.pw + (e ? (small ? 6 : 10) * Math.min(e, 1) : 0);
        if (k) x += gap * Math.min(1, grow[k] * 4);
        const s = side(lw), g = lw > 3 ? letter(l.ch === 'O' ? 'o' : l.ch, Math.max(2, lw - 2 * s), fit) : { d: '' }, ty = t + capH - fit;
        l.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`; l.el.style.width = Math.max(0, w).toFixed(2) + 'px'; l.el.style.height = h.toFixed(2) + 'px';
        l.path.setAttribute('d', g.d); l.path.setAttribute('transform', `translate(${s.toFixed(2)},${ty.toFixed(2)})`);
        l.pane.style.cssText = `width:${l.pw.toFixed(2)}px;height:${capH.toFixed(2)}px;top:${t}px;visibility:${l.pw > 1 ? 'visible' : 'hidden'}`;
        if (l.screen && g.k) l.screen.style.cssText = `left:${(s + g.k[0] - 1).toFixed(1)}px;top:${(ty + g.k[1] - 1).toFixed(1)}px;width:${(g.k[2] - g.k[0] + 2).toFixed(1)}px;height:${(g.k[3] - g.k[1] + 2).toFixed(1)}px`;
        l.el.classList.toggle('thin', lw < 96); l.x = x; l.w = w; l.lw = lw; x += w;
      });
      r.y = y; r.h = h; y += h + gap;
    });
    head.style.transform = `translateX(${headX.v.toFixed(1)}px)`;
  }
  const wake = ticker(now => {
    let live = headX.step(now);
    L.forEach(l => { if (l.open.step(now)) live = true; if (l.grow.step(now)) live = true; });
    rows.forEach(r => { if (r.tall.step(now)) live = true; });
    draw(); return live;
  });

  /* ---- opening clips ---- */
  function open(i, x) {
    if (i >= 0 && L[i].item.blank) i = -1;
    if (i !== active) {
      if (active >= 0) { L[active].open.to(0, 560); L[active].el.classList.remove('on'); }
      active = i;
      rows.forEach(r => r.tall.to(i < 0 ? 1 : r.ids.includes(i) ? 1.34 : (small ? .82 : .8)));
      if (i >= 0) { L[i].open.to(1, 640); L[i].el.classList.add('on'); if (!small || devicePixelRatio > 1) sharpen(L[i].pane); emit('tick'); }
      root.classList.toggle('busy', i >= 0);
    }
    if (x != null) headX.set(x); wake();
  }
  const frameOf = (l, k) => { if (l.f !== k) { l.f = k; l.pane.style.setProperty('--f', k); } };

  function at(x, y) {
    const r = rows[clamp(Math.floor(y / H * rows.length), 0, rows.length - 1)];
    let k = r.rest.findIndex(b => x <= b[1] + gap / 2); if (k < 0) k = r.rest.length - 1;
    return r.ids[k];
  }
  function scrub(e) {
    if (document.documentElement.classList.contains('razor')) return;
    const b = root.getBoundingClientRect(), x = clamp(e.clientX - b.left, 0, W), y = clamp(e.clientY - b.top, 0, H - 1);
    const i = at(x, y), l = L[i]; auto.hold(); open(i, x);
    if (!l.item.pack && l.item.n > 1 && l.pw > 20) frameOf(l, clamp(Math.floor((x - (l.x + l.lw)) / l.pw * l.item.n), 0, l.item.n - 1));
  }

  /* ---- left alone, it demos itself ---- */
  const auto = (() => {
    let t = 0, k = 0, cuts = 0, on = false, held = 0, seen = true, paused = calm();
    const order = []; { const by = words.map((_, w) => L.map((l, i) => i).filter(i => L[i].word === w)); const mx = Math.max(...by.map(b => b.length)); for (let j = 0; j < mx; j++) by.forEach((b, w) => { const i = b[(j * 2 + w) % b.length]; if (!order.includes(i)) order.push(i); }); L.forEach((l, i) => { if (!order.includes(i)) order.push(i); }); }
    const beat = () => {
      if (!on || paused || !seen || document.hidden || performance.now() < held) return;
      const l = L[active];
      if (l && cuts < Math.max(3, l.item.n || 1)) { cuts++; frameOf(l, cuts % (l.item.n || 1)); return; }
      cuts = 0; const i = order[k++ % order.length], r = rows.find(r => r.ids.includes(i)), b = r.rest[r.ids.indexOf(i)]; open(i); headX.to((b[0] + b[1]) / 2, 640); frameOf(L[i], 0); wake();
    };
    setInterval(beat, 520);
    near(root, v => { seen = v; });
    return { start() { on = true; }, hold(ms = 5200) { held = performance.now() + ms; cuts = 9; }, pause(v) { paused = v || calm(); } };
  })();
  on('motion', v => auto.pause(!v));

  /* ---- the two screens in the O's ---- */
  function screens() {
    L.filter(l => l.screen).forEach((l, s) => {
      const list = featured().filter(v => (l.word === 0 ? v.ar >= 1 : v.ar < 1)).slice(0, 5); if (!list.length) return;
      l.screen.innerHTML = list.map(v => strip(v, { eager: true })).join('');
      const st = [...l.screen.children], cuts = []; for (let f = 0; f < 4; f++) list.forEach((v, j) => { if (f < v.n) cuts.push([j, f]); });
      let c = s * 2; const cut = () => { const [j, f] = cuts[c++ % cuts.length]; st.forEach((e, q) => { e.style.visibility = q === j ? 'visible' : 'hidden'; }); st[j].style.setProperty('--f', f); };
      cut(); let seen = true, go = !calm(); near(root, v => { seen = v; }); on('motion', v => { go = v && !calm(); });
      setInterval(() => { if (seen && go && !document.hidden) cut(); }, s ? 430 : 600);
    });
  }

  /* ---- input ---- */
  const go = i => { const l = L[i]; if (l.item.pack) emit('goto', 'packaging'); else if (!l.item.blank) play(l.item, l.pane, D.videos); };
  root.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) scrub(e); });
  root.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { root._was = active; scrub(e); } });
  root.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { auto.hold(1600); } });
  root.addEventListener('click', e => {
    const b = e.target.closest('.ltr'); if (!b) return; const i = L.findIndex(l => l.el === b);
    if (e.detail && touchy && root._was !== active) { root._was = active; return; }   // first tap opens the clip, second tap plays it
    open(i); go(i);
  });
  root.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[e.key]; if (!step) return;
    e.preventDefault(); const cur = L.findIndex(l => l.el === document.activeElement), nx = clamp((cur < 0 ? 0 : cur) + step, 0, L.length - 1);
    L.forEach((l, i) => { l.el.tabIndex = i === nx ? 0 : -1; }); L[nx].el.focus();
  });
  root.addEventListener('focusin', e => { const i = L.findIndex(l => l.el === e.target); if (i >= 0 && e.target.matches(':focus-visible')) { auto.hold(20000); open(i); headX.to(L[i].x + 20); wake(); } });

  /* ---- first frame: each letter pushes in and squeezes the ones before it ---- */
  measure(); headX.set(0); draw(); root.classList.add('live');
  new ResizeObserver(() => { measure(); draw(); }).observe(root);
  if (calm()) { screens(); open(L.findIndex(l => !l.item.pack)); return; }
  L.forEach((l, i) => setTimeout(() => { l.grow.to(1, 780); wake(); }, 60 + 62 * (rows.length > 2 ? i : (l.word ? i - words[0].length : i) * (l.word ? 1 : 1.5))));
  headX.to(W, 1500); wake(); screens();
  setTimeout(() => auto.start(), 1350);
}
