/* The name.
   Heavy letters on an empty page. One at a time a letter opens: the others squeeze up and make room for a real project,
   then it closes and the name is whole again. An O does not step aside, it stretches and shows the film through its own hole.
   Point at a letter and its film stays; move across the film and you scrub it. */
import { $, Tween, ticker, clamp, calm, touchy, near, esc, emit, on, cutting } from './util.js';
import { letter, natural, slimmest } from './type.js';
import { D, featured, strip, sharpen } from './data.js';

const SPACE = .3, LINE = 46;   // word space in letter heights; room kept free under the name for the caption
const PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>';

/* Give each letter a project. The holes in the O's are wide, so they get the bucket and a landscape film; the other landscape films are spread out. */
function cast(chars) {
  const all = featured(), wide = all.filter(v => v.ar >= 1), pack = D.services.find(s => s.pack), out = chars.map(() => null);
  chars.forEach((ch, i) => { if (ch === 'O') out[i] = pack && !out.some(o => o && o.pack) ? { pack: true, short: 'Ortho Track bucket', category: pack.name, ar: 1.4, n: 1 } : wide.shift() || null; });
  const free = out.map((o, i) => o ? -1 : i).filter(i => i >= 0), some = wide.splice(0, Math.ceil(free.length / 2)), rest = [...all.filter(v => v.ar < 1), ...wide];
  some.forEach((v, j) => { out[free[Math.floor((j + .5) * free.length / some.length)]] = v; });
  return out.map((o, i) => o || rest.shift() || D.videos[i % (D.videos.length || 1)] || { blank: true, short: '', category: '', ar: 1.4, n: 1 });   // no videos published yet
}

export function hero({ play }) {
  const root = $('name'), brand = (D.content.nav && D.content.nav.brand || 'Anmol Chandiok').toUpperCase().replace(/[^A-Z0-9 ]/g, '');
  const words = brand.split(' ').filter(Boolean).slice(0, 3), chars = [...words.join('')], items = cast(chars);
  const L = chars.map((ch, i) => ({ ch, i, item: items[i], ring: ch === 'O', open: new Tween(0, 640), grow: new Tween(calm() ? 1 : 0, 760), f: -1 }));
  { let i = 0; words.forEach((w, k) => [...w].forEach((_, j) => { L[i].word = k; L[i].first = k > 0 && !j; i++; })); }
  const head = document.createElement('span'); head.className = 'name-head'; head.setAttribute('aria-hidden', 'true');
  const cap = document.createElement('span'); cap.className = 'name-cap'; cap.setAttribute('aria-hidden', 'true');

  L.forEach(l => {
    const el = l.el = document.createElement('button'); el.type = 'button'; el.className = 'ltr'; el.tabIndex = l.i ? -1 : 0;
    el.innerHTML = `<span class="vh">${esc(l.ch)}: ${esc(l.item.short)}, ${esc(l.item.category)}. ${l.item.pack ? 'See it in 3D' : 'Play the film'}</span>${l.ring ? '<span class="o-screen frame"></span>' : ''}<svg aria-hidden="true"><path/></svg>${l.ring ? '' : '<span class="ltr-pane frame" aria-hidden="true"></span>'}`;
    l.path = el.querySelector('path'); l.pane = el.querySelector('.frame'); root.appendChild(el);
  });
  root.append(head, cap);
  /* pictures are only fetched for a letter that is about to open */
  const fill = l => { if (l.full || l.item.blank) return; l.full = true; l.pane.innerHTML = l.item.pack ? '<span class="strip" style="--n:1;--ar:1.08"><img src="/packaging/ortho-track/poster.webp" alt=""></span>' : strip(l.item, { eager: true }); if (H > 230 || devicePixelRatio > 1) sharpen(l.pane); };

  /* ---- geometry: how tall the letters are, how many lines, and how wide each film can get ---- */
  let W = 0, H = 0, gap = 6, lead = 16, rows = [], active = -1;
  const sum = (ids, fn) => ids.reduce((a, i) => a + fn(L[i]), 0), slim = l => slimmest(l.ch) * 1.03;
  function arrange() {
    W = root.clientWidth; const room = root.clientHeight - LINE, tight = W < 560, all = L.map((_, i) => i), lines = words.map((_, w) => all.filter(i => L[i].word === w));
    const set = W / room > 1.45 ? [all] : tight ? lines.flatMap(r => r.length > 5 ? [r.slice(0, Math.ceil(r.length / 2)), r.slice(Math.ceil(r.length / 2))] : [r]) : lines;   // one line, a line per word, or three short ones on a phone
    gap = clamp(W * .005, 4, 9); lead = tight ? 14 : 20;
    H = Math.min(...set.map(ids => (W - gap * ids.length) / (sum(ids, slim) + SPACE * sum(ids.slice(1), l => l.first ? 1 : 0) + (tight ? .92 : 1.62))), (room - lead * (set.length - 1)) / set.length);
    const top = Math.max(0, (root.clientHeight - LINE - H * set.length - lead * (set.length - 1)) / 2);
    rows = set.map((ids, k) => {
      const spare = W - gap * ids.length - H * (sum(ids, slim) + SPACE * sum(ids.slice(1), l => l.first ? 1 : 0));
      ids.forEach(i => { const l = L[i]; l.pw = Math.min(spare, H * (l.item.ar >= 1 ? l.item.ar : .74)); }); return { ids, y: top + k * (H + lead) };
    });
    goals();
  }
  /* Widths for one line. An open film takes what it needs and the letters share the rest: all of them go from as thin as they can be to their natural width together. */
  function solve(r, openOf, growOf) {
    let used = 0, lo = 0, hi = 0;
    r.ids.forEach((i, k) => { const l = L[i], e = openOf(l), g = growOf(l), s = slim(l) * H; used += l.pw * e + (k ? gap * Math.min(1, g * 4) : 0) + (l.ring ? 0 : gap * Math.min(1, e * 6)) + (k && l.first ? SPACE * H * g : 0); lo += g * s; hi += g * Math.max(0, natural(l.ch) * H - s); });
    const t = (W - used - lo) / (hi || 1); let x = 0;
    return r.ids.map((i, k) => {
      const l = L[i], e = openOf(l), g = growOf(l), s = slim(l) * H, n = Math.max(s, natural(l.ch) * H), w = g * clamp(s + (n - s) * t, s * Math.min(1, (W - used) / lo), n * 1.7) + (l.ring ? l.pw * e : 0);
      if (k) x += gap * Math.min(1, g * 4) + (l.first ? SPACE * H * g : 0);
      const px = l.ring ? x : x + w + gap * Math.min(1, e * 6), pw = l.ring ? w : l.pw * e, b = { x, w, px, pw, end: Math.max(x + w, px + pw) }; x = b.end; return b;
    });
  }
  const goals = () => rows.forEach(r => { r.goal = solve(r, l => l.i === active ? 1 : 0, () => 1); });

  let boxes = [];
  function draw() {
    rows.forEach(r => solve(r, l => Math.max(0, l.open.v), l => Math.max(0, l.grow.v)).forEach((b, k) => {
      const l = L[r.ids[k]], e = Math.max(0, l.open.v), g = b.w > 3 ? letter(l.ch, b.w, H, l.ring ? Math.min(1, e * 1.4) : 0) : { d: '' }; boxes[l.i] = b;
      l.el.style.transform = `translate(${b.x.toFixed(2)}px,${r.y.toFixed(1)}px)`; l.el.style.width = Math.max(0, b.end - b.x).toFixed(2) + 'px'; l.el.style.height = H.toFixed(1) + 'px';
      l.path.setAttribute('d', g.d);
      if (!l.ring) l.pane.style.cssText = `transform:translateX(${(b.px - b.x).toFixed(2)}px);width:${b.pw.toFixed(2)}px;height:${H.toFixed(1)}px;visibility:${b.pw > 1 ? 'visible' : 'hidden'};--f:${Math.max(0, l.f)}`;
      else if (g.k) l.pane.style.cssText = `left:${(g.k[0] - 1).toFixed(1)}px;top:${(g.k[1] - 1).toFixed(1)}px;width:${(g.k[2] - g.k[0] + 2).toFixed(1)}px;height:${(g.k[3] - g.k[1] + 2).toFixed(1)}px;opacity:${Math.min(1, e * 2.5).toFixed(2)};--f:${Math.max(0, l.f)}`;
    }));
  }
  /* the orange line pushes the letters in at the start, and after that it runs through whichever film is open */
  let run = null, spot = 0, entering = !calm();
  function line(now) {
    let x = 0, y = 0, o = 0;
    if (entering) { const l = L.findLast(l => l.grow.v > 0) || L[0], r = rows.find(r => r.ids.includes(l.i)); x = (boxes[l.i] ? boxes[l.i].end : 0) + 5; y = r.y; o = 1; }
    else if (active >= 0) {
      const l = L[active], b = boxes[active], r = rows.find(r => r.ids.includes(active)); if (run) spot = clamp((now - run.t0) / run.dur);
      x = b.px + b.pw * spot; y = r.y; o = clamp(l.open.v * 2 - .5); const f = clamp(Math.floor(spot * l.item.n), 0, l.item.n - 1); if (l.f !== f) { l.f = f; l.pane.style.setProperty('--f', f); }
    }
    head.style.cssText = `transform:translate(${x.toFixed(1)}px,${(y - 7).toFixed(1)}px);height:${(H + 14).toFixed(1)}px;opacity:${o.toFixed(2)}`;
  }
  const wake = ticker(now => {
    let live = false; L.forEach(l => { if (l.open.step(now)) live = true; if (l.grow.step(now)) live = true; });
    draw(); line(now); return live || (run && active >= 0 && spot < 1);
  });

  /* ---- opening and closing ---- */
  function open(i) {
    if (i >= 0 && L[i].item.blank) i = -1; if (i === active) return;
    if (active >= 0) L[active].open.to(0, 560);
    active = i; run = null; goals(); cap.classList.toggle('on', i >= 0);
    if (i >= 0) {
      const l = L[i]; fill(l); l.f = 0; l.open.to(1, 640); emit('tick');
      cap.innerHTML = `${PLAY}<b>${esc(l.item.short)}</b><span>${esc(l.item.category)}</span>`;
      const r = rows.find(r => r.ids.includes(i)), b = r.goal[r.ids.indexOf(i)], end = rows.at(-1).y + H; cap.style.transform = `translate(${clamp(rows.length > 1 && W < 560 ? 0 : b.px, 0, Math.max(0, W - cap.offsetWidth)).toFixed(0)}px,${(end + 16).toFixed(0)}px)`;
    }
    wake();
  }

  /* ---- left alone, it goes through the projects by itself: one opens, plays, closes, and there is a pause ---- */
  const auto = (() => {
    let t = 0, k = 0, seen = true, paused = calm(), held = false;
    const wide = L.filter(l => l.item.ar >= 1), tall = L.filter(l => l.item.ar < 1), order = []; const spread = a => a.map((_, j) => a[(j * (a.length % 3 ? 3 : 2)) % a.length]).filter((v, j, s) => s.indexOf(v) === j);
    { const a = spread(wide), b = spread(tall); while (a.length || b.length) { if (a.length) order.push(a.shift().i); if (b.length) order.push(b.shift().i); } L.forEach(l => { if (!order.includes(l.i)) order.push(l.i); }); }
    const next = () => {
      clearTimeout(t); if (paused || held) return; if (!seen || document.hidden || cutting()) { t = setTimeout(next, 500); return; }
      const i = order[k++ % order.length], dur = clamp(L[i].item.n * 850, 2400, 3600); fill(L[order[k % order.length]]); open(i); spot = 0; run = { t0: performance.now() + 420, dur }; wake();
      t = setTimeout(() => { open(-1); t = setTimeout(next, 1300); }, dur + 520);
    };
    near(root, v => { seen = v; });
    return { first: () => { fill(L[order[0]]); }, start: () => { t = setTimeout(next, 500); }, hold() { held = true; clearTimeout(t); run = null; }, free(ms) { if (!held) return; held = false; clearTimeout(t); t = setTimeout(() => { open(-1); t = setTimeout(next, 1600); }, ms); }, pause(v) { paused = v || calm(); clearTimeout(t); if (paused) run = null; else if (!held) t = setTimeout(next, 300); } };
  })();
  on('motion', v => auto.pause(!v));

  /* ---- input. What is under the pointer is decided by where things are going to be, so nothing flickers while it moves. ---- */
  function hit(e) {
    const b = root.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, r = rows.find(r => y > r.y - lead / 2 - 2 && y < r.y + H + lead / 2 + 2); if (!r) return -1;
    const k = r.goal.findIndex(v => x < v.end + gap / 2); return r.ids[k < 0 ? r.ids.length - 1 : k];
  }
  const scrub = e => { if (active < 0) return; const b = boxes[active]; if (b.pw > 20) { spot = clamp((e.clientX - root.getBoundingClientRect().left - b.px) / b.pw, 0, .999); wake(); } };
  const go = i => { const l = L[i]; if (l.item.pack) emit('goto', 'packaging'); else if (!l.item.blank) play(l.item, l.pane, D.videos); };
  let dwell = 0, was = -1; const all = () => { L.forEach(fill); };
  root.addEventListener('pointerenter', () => { if (!touchy) all(); }, { once: true });
  root.addEventListener('pointermove', e => {
    if (cutting() || entering || (e.pointerType !== 'mouse' && !e.buttons)) return; const i = hit(e); clearTimeout(dwell); root.classList.toggle('hot', i >= 0);
    if (i < 0) { auto.free(500); return; }
    auto.hold(); if (i !== active) dwell = setTimeout(() => { open(i); scrub(e); }, active < 0 ? 60 : 30); else scrub(e);
  });
  root.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || cutting() || entering) return; was = active; const i = hit(e); if (i >= 0) { auto.hold(); open(i); scrub(e); } });
  root.addEventListener('pointerleave', e => { clearTimeout(dwell); root.classList.remove('hot'); auto.free(e.pointerType === 'mouse' ? 500 : 6000); });
  root.addEventListener('click', e => {
    if (!e.detail) { const b = e.target.closest('.ltr'), l = L.find(l => l.el === b); if (l) { open(l.i); go(l.i); } return; }   // from the keyboard
    const i = e.target.closest('.name-cap') ? active : hit(e); if (i < 0) return; if (i !== active) { auto.hold(); open(i); return; }
    if (touchy && was !== i) { was = i; return; }   // on a phone the first tap opens a letter and the second one plays it
    go(i);
  });
  root.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[e.key]; if (!step) return;
    e.preventDefault(); const cur = L.findIndex(l => l.el === document.activeElement), nx = clamp((cur < 0 ? 0 : cur) + step, 0, L.length - 1);
    L.forEach((l, i) => { l.el.tabIndex = i === nx ? 0 : -1; }); L[nx].el.focus();
  });
  root.addEventListener('focusin', e => { const l = L.find(l => l.el === e.target); if (l && e.target.matches(':focus-visible')) { auto.hold(); open(l.i); spot = 0; wake(); } });
  root.addEventListener('focusout', e => { if (!root.contains(e.relatedTarget)) auto.free(400); });

  /* ---- first frame ---- */
  arrange(); draw(); root.classList.add('live');
  new ResizeObserver(() => { arrange(); draw(); line(performance.now()); }).observe(root);
  if (calm()) { spot = 0; open((L.find(l => l.item.ar >= 1 && !l.item.pack) || L[0]).i); return; }
  auto.first(); L.forEach((l, i) => setTimeout(() => { l.grow.to(1, 780); wake(); }, 80 + 64 * i));
  setTimeout(() => { entering = false; wake(); auto.start(); }, 80 + 64 * L.length + 700);
}
