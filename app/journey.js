/* The career as a real timeline: years along the top, jobs as thin lines that overlap where they overlapped in life.
   Drag across it and the text underneath is whatever was going on at that moment. Stops come from the #journey-data block in index.html. */
import { $, $$, esc, clamp, calm, once, Tween, ticker, cutting } from './util.js';
import { D } from './data.js';
import { tick } from './sound.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ROW = 58;
const today = (() => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth() + 1; })();

/* "2024-11", "now", or read off the written dates ("2023 – 2024", "Sep 2023 – Dec 2023") */
function month(s, end) { if (!s) return null; if (s === 'now') return today; const [y, m] = s.split('-').map(Number); return y * 12 + (m ? m - (end ? 0 : 1) : end ? 12 : 0); }
function written(when, end) {
  const p = String(when || '').split(/\s*[–-]\s*/), t = (end ? p[1] || p[0] : p[0]) || ''; if (/now/i.test(t)) return today;
  const y = +(t.match(/\d{4}/) || [])[0], m = MONTHS.findIndex(k => t.toLowerCase().startsWith(k.toLowerCase())); return y ? y * 12 + (m < 0 ? (end ? 12 : 0) : m + (end ? 1 : 0)) : null;
}

export function journey({ play }) {
  const J = D.journey; if (!J.length) { $('journey').hidden = true; return; }
  const root = $('jr');
  J.forEach(s => {
    s.a = month(s.start) ?? written(s.when); s.b = s.now ? today : month(s.end, true) ?? written(s.when, true) ?? s.a + 6; if (s.b <= s.a) s.b = s.a + 1;
    s.films = (s.shots || []).map(id => D.videos.find(v => v.id === id)).filter(Boolean);
  });
  $('journey').dataset.colors = J.map((s, i) => s.label || ['violet', 'mint', 'sky', 'mango', 'rose', 'sand'][i % 6]).join(',');
  const from = Math.floor(Math.min(...J.map(s => s.a)) / 12) * 12, to = Math.max(today, ...J.map(s => s.b)), span = to - from, pct = m => (m - from) / span * 100;

  /* overlapping jobs go on separate lines */
  const ends = []; J.forEach(s => { let r = ends.findIndex(e => e <= s.a); if (r < 0) r = ends.length; ends[r] = s.b; s.row = r; });
  const years = []; for (let y = from / 12; y * 12 < to; y++) if (pct(y * 12) < 93) years.push(y);
  root.innerHTML = `<div class="jr-map"><div class="jr-years">${years.map(y => `<span style="left:${pct(y * 12).toFixed(2)}%">${y}</span>`).join('')}</div>
    <div class="jr-tracks" style="height:${ends.length * ROW}px">${J.map((s, i) => `<button type="button" class="jr-clip" data-i="${i}" aria-label="${esc(s.company)}, ${esc(s.when)}" style="left:${pct(s.a).toFixed(2)}%;width:calc(${(pct(s.b) - pct(s.a)).toFixed(2)}% - 4px);top:${s.row * ROW}px"><span>${esc(s.company)}</span></button>`).join('')}</div><div class="jr-head"></div></div><div class="jr-stop" aria-live="polite"></div>`;
  const map = root.querySelector('.jr-map'), tracks = root.querySelector('.jr-tracks'), head = root.querySelector('.jr-head'), stop = root.querySelector('.jr-stop'), clips = $$('.jr-clip', root);

  /* a name may run past the end of its own line as long as it does not touch the next one; near the right edge it is set from the right */
  const names = () => {
    const W = map.clientWidth, free = {};
    J.map((s, i) => i).sort((a, b) => J[a].a - J[b].a).forEach(i => {
      const s = J[i], c = clips[i], t = c.firstChild, x = pct(s.a) / 100 * W, end = pct(s.b) / 100 * W, next = Math.min(W, ...J.filter(o => o.row === s.row && o.a > s.a).map(o => pct(o.a) / 100 * W - 8)), low = free[s.row] || 0; c.classList.remove('flip'); t.hidden = false;
      const ok = [s.company, s.company.split(' · ')[0], s.company.split(' ')[0]].some(v => { t.textContent = v; const w = t.offsetWidth; if (x + w <= next) { free[s.row] = Math.max(end, x + w) + 14; return true; } if (next === W && end - w >= low) { c.classList.add('flip'); free[s.row] = W; return true; } return false; }); t.hidden = !ok; if (!ok) free[s.row] = Math.max(low, end + 8);
    });
  };
  const words = s => `<div><h3>${esc(s.company)}</h3><p class="when">${esc(s.when)}</p></div><div><p class="role">${esc(s.role)}</p><p>${esc(s.desc)}</p>${s.films.length ? `<p><button type="button" class="link" data-play>${s.films.length > 1 ? `Watch ${s.films.length} films from here` : 'Watch a film from here'}</button></p>` : ''}${s.side ? `<p><a class="link" href="${esc(s.side.href)}">${esc(s.side.label)}</a></p>` : ''}</div>`;
  /* every stop gets the height of the longest one, so the page below holds still while the years play */
  const level = () => { const probe = stop.cloneNode(false); probe.style.cssText = `position:absolute;visibility:hidden;min-height:0;width:${stop.offsetWidth}px`; root.appendChild(probe); let tall = 0; J.forEach(s => { probe.innerHTML = words(s); tall = Math.max(tall, probe.offsetHeight); }); probe.remove(); stop.style.setProperty('--tall', tall + 'px'); };
  const size = () => { names(); level(); };

  let now = -1;
  function pick(i) { if (i === now || !J[i]) return; now = i; tick(); clips.forEach((c, k) => c.classList.toggle('on', k === i)); stop.innerHTML = words(J[i]); }
  const x = new Tween(0, 2600); let auto = false;
  const paint = () => { head.style.transform = `translateX(${(x.v / 100 * map.clientWidth).toFixed(1)}px)`; };
  /* the job at this moment: the line under the pointer, else whichever started last and was still running */
  const at = (p, y) => {
    const m = from + p / 100 * span; if (y != null) { const r = Math.floor(y / ROW), hit = J.findIndex(s => s.row === r && m >= s.a && m < s.b); if (hit >= 0) return hit; }
    let best = -1; J.forEach((s, i) => { if (m >= s.a && m < s.b) best = i; }); if (best < 0) J.forEach((s, i) => { if (m >= s.a) best = i; }); return Math.max(0, best);
  };
  const wake = ticker(t => { const live = x.step(t); paint(); if (auto) pick(at(x.v)); return live; });
  const move = e => { if (cutting()) return; auto = false; const b = map.getBoundingClientRect(), p = clamp((e.clientX - b.left) / b.width) * 100; x.set(p); wake(); pick(at(p, e.clientY - tracks.getBoundingClientRect().top)); };
  map.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) move(e); }); map.addEventListener('pointerdown', move);
  clips.forEach((c, i) => c.addEventListener('focus', () => { if (!c.matches(':focus-visible')) return; auto = false; x.set(pct((J[i].a + J[i].b) / 2)); wake(); pick(i); }));
  stop.addEventListener('click', e => { if (e.target.closest('[data-play]')) play(J[now].films[0], null, J[now].films); });

  /* the first time it is seen, it plays through to today */
  x.set(calm() ? 100 : 0); paint(); pick(calm() ? J.length - 1 : 0); size(); addEventListener('resize', size); if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
  if (!calm()) once(map, () => { auto = true; x.to(99.6, 3200); wake(); }, '-25% 0px');
}
