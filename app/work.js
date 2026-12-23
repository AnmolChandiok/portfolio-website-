/* The work, packed edge to edge in its true shapes: vertical and landscape films share rows without cropping.
   Move across a film to scrub it. On a phone, scrolling does the scrubbing. */
import { $, $$, esc, clamp, touchy, calm, on } from './util.js';
import { D, strip, sharpen } from './data.js';
import { Word } from './type.js';
import { tick } from './sound.js';

let tiles = [], filter = 'All', setFilter = () => {};
export const showOnly = c => setFilter(c);

export function clipHTML(v, extra = '') {
  return `<span class="clip-name"><b>${esc(v.short)}</b>${v.client ? `<i>${esc(v.client)}</i>` : ''}</span><span class="frame clip-frame">${strip(v)}${extra}<span class="clip-line"></span></span>`;
}
/* hover scrubbing for any element that holds a strip */
export function scrubbable(el, v, area = el) {
  const n = v.n || 1; let f = 0, vid = null;
  const set = k => { if (k !== f) { f = k; area.style.setProperty('--f', k); tick(); } };
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const b = area.getBoundingClientRect(), x = clamp((e.clientX - b.left) / b.width, 0, .999); area.style.setProperty('--x', x.toFixed(3)); set(Math.floor(x * n)); });
  el.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return; el.classList.add('scrub');
    // a silent clip uploaded from the admin page beats stills
    if (v.previewMode === 'clip' && v.preview && !calm()) { vid = document.createElement('video'); Object.assign(vid, { src: v.preview, muted: true, loop: true, autoplay: true, playsInline: true, className: 'clip-video' }); area.appendChild(vid); vid.play().catch(() => {}); }
    const own = area.querySelector('.strip video'); if (own) own.play().catch(() => {});
  });
  el.addEventListener('pointerleave', () => { el.classList.remove('scrub'); set(0); if (vid) { vid.remove(); vid = null; } const own = area.querySelector('.strip video'); if (own) own.pause(); });
  return set;
}

export function work({ play }) {
  const grid = $('grid'), tabs = $('tabs');
  if (!D.videos.length) { $('work').hidden = true; return null; }
  $('work').dataset.colors = D.videos.map(v => v.label).join(',');
  const word = new Word($('work-word'), 'Work', { screens: true });

  /* the O of WORK previews whatever is under the pointer */
  const screen = word.screens.find(Boolean); let mirrored = null;
  const mirror = v => { if (screen && v && mirrored !== v) { mirrored = v; screen.innerHTML = strip(v, { eager: true }); sharpen(screen); } };

  tiles = D.videos.map(v => {
    const t = document.createElement('button'); t.type = 'button'; t.className = 'clip'; t.style.setProperty('--c', `var(--${v.label})`);
    t.innerHTML = clipHTML(v, `${v.duration ? `<span class="clip-len">${esc(v.duration)}</span>` : ''}<span class="go">Play</span>`);
    const frame = t.querySelector('.clip-frame'); t._set = scrubbable(t, v, frame); t._v = v; t._ar = v.ar;
    t.addEventListener('pointerenter', () => mirror(v)); t.addEventListener('focus', () => mirror(v));
    t.addEventListener('pointermove', () => { if (screen) screen.style.setProperty('--f', frame.style.getPropertyValue('--f') || 0); });
    t.addEventListener('click', () => play(v, frame, tiles.filter(x => !x.hidden).map(x => x._v)));
    const own = t.querySelector('video'); if (own) own.addEventListener('loadedmetadata', () => { if (own.videoWidth) { t._ar = own.videoWidth / own.videoHeight; t.querySelector('.strip').style.setProperty('--ar', t._ar); layout(); } });
    grid.appendChild(t); return t;
  });
  mirror(D.videos.find(v => v.ar > 1) || D.videos[0]);

  /* rows of equal height that exactly fill the width */
  let W = 0;
  function layout() {
    W = grid.clientWidth; if (!W) return;
    const list = tiles.filter(t => !t.hidden), gap = W < 600 ? 5 : 8, bar = W < 600 ? 24 : 28, target = W < 520 ? 262 : W < 900 ? 300 : Math.min(430, W * .27), rows = []; let row = [], sum = 0;
    list.forEach(t => { row.push(t); sum += t._ar; if (sum * target + gap * (row.length - 1) >= W) { rows.push([row, sum]); row = []; sum = 0; } });
    if (row.length) {
      // a short last row borrows from the one above instead of stretching or dangling
      const prev = rows.at(-1);
      if (prev && sum * target < W * .6) while (prev[0].length > 1 && sum * target < W * .6) { const m = prev[0].pop(); prev[1] -= m._ar; row.unshift(m); sum += m._ar; }
      if (prev && prev[0].length === 1 && sum * target < W * .6 && W / (prev[1] + sum) > 120) { prev[0].push(...row); prev[1] += sum; } else rows.push([row, sum]);
    }
    let y = 0;
    rows.forEach(([r, s]) => {
      const h = Math.min((W - gap * (r.length - 1)) / s, target * (W < 600 ? 1.3 : 1.75)); let x = 0;
      r.forEach(t => { const w = h * t._ar; t.style.width = w.toFixed(1) + 'px'; t.style.height = (h + bar).toFixed(1) + 'px'; t.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; t.classList.toggle('narrow', w < 250); if (w * devicePixelRatio > 420) t._sharp = true; x += w + gap; });
      y += h + bar + gap;
    });
    grid.style.height = Math.max(0, y - gap).toFixed(0) + 'px';
  }

  /* filters: one label per kind of work */
  const cats = [{ name: 'All', count: D.videos.length }, ...D.cats.filter(c => c.count)];
  tabs.innerHTML = cats.map(c => `<button type="button" class="tab" aria-pressed="${c.name === 'All'}" data-cat="${esc(c.name)}"${c.label ? ` style="--c:var(--${c.label})"` : ''}>${c.name === 'All' ? 'All work' : esc(c.name)}<sup>${c.count}</sup></button>`).join('');
  setFilter = c => {
    filter = cats.some(x => x.name === c) ? c : 'All';
    $$('.tab', tabs).forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === filter));
    tiles.forEach(t => { const show = filter === 'All' || t._v.category === filter; if (show && t.hidden) { t.hidden = false; t.classList.add('fresh'); setTimeout(() => t.classList.remove('fresh'), 30); } else t.hidden = !show; });
    layout(); mirror(tiles.find(t => !t.hidden)._v);
    $('work-count').textContent = `${tiles.filter(t => !t.hidden).length} films`;
  };
  tabs.addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) setFilter(b.dataset.cat); });
  document.addEventListener('click', e => { const a = e.target.closest('[data-filter]'); if (a) setFilter(a.dataset.filter); });

  layout(); new ResizeObserver(() => { if (grid.clientWidth !== W) layout(); }).observe(grid); setFilter('All');

  /* sharp frames as tiles arrive; on touch screens the scroll position picks the frame */
  const io = new IntersectionObserver(es => es.forEach(e => { e.target._in = e.isIntersecting; if (e.isIntersecting && e.target._sharp) { sharpen(e.target); e.target._sharp = false; } }), { rootMargin: '300px 0px' });
  tiles.forEach(t => io.observe(t));
  if (touchy && !calm()) {
    let q = 0; const run = () => { q = 0; tiles.forEach(t => { if (!t._in || t.hidden || t._v.n < 2) return; const b = t.getBoundingClientRect(), k = clamp((innerHeight * .86 - b.top) / (innerHeight * .72 + b.height * .3), 0, .999); t._set(Math.floor(k * t._v.n)); }); };
    addEventListener('scroll', () => { if (!q) q = requestAnimationFrame(run); }, { passive: true });
  }

  /* WORK leans towards the pointer */
  const el = $('work-word');
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || calm()) return; const x = (e.clientX - el.getBoundingClientRect().left) / el.clientWidth * word.word.length - .5; word.lean([...word.word].map((_, i) => 1 + 1.1 * Math.exp(-((i - x) ** 2) / .5))); });
  el.addEventListener('pointerleave', () => word.lean([...word.word].map(() => 1)));
  return word;
}
