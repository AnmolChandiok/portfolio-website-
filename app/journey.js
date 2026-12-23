/* The career as a real timeline: years along the top, jobs as clips that overlap where they overlapped in life.
   Stops come from the #journey-data block in index.html. */
import { $, $$, esc, clamp, calm, once, Tween, ticker, cutting } from './util.js';
import { D, strip, sharpen } from './data.js';
import { tick } from './sound.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], COLORS = ['violet', 'mint', 'sky', 'mango', 'rose', 'sand'];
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
  J.forEach((s, i) => {
    s.a = month(s.start) ?? written(s.when); s.b = s.now ? today : month(s.end, true) ?? written(s.when, true) ?? s.a + 6; if (s.b <= s.a) s.b = s.a + 1;
    s.label = s.label || COLORS[i % COLORS.length]; s.films = (s.shots || []).map(id => D.videos.find(v => v.id === id)).filter(Boolean); s.pics = (s.shots || []).filter(x => /\.(jpe?g|png|webp|avif|gif)$/i.test(x));
  });
  $('journey').dataset.colors = J.map(s => s.label).join(',');
  const from = Math.floor(Math.min(...J.map(s => s.a)) / 12) * 12, to = Math.max(today, ...J.map(s => s.b)), span = to - from, pct = m => (m - from) / span * 100;

  /* overlapping jobs go on separate tracks */
  const ends = []; J.forEach(s => { let r = ends.findIndex(e => e <= s.a); if (r < 0) r = ends.length; ends[r] = s.b; s.row = r; });
  const rows = ends.length, years = []; for (let y = from / 12; y * 12 < to; y++) if (pct(y * 12) < 93) years.push(y);
  root.innerHTML = `<div class="jr-map"><div class="jr-years">${years.map(y => `<span style="left:${pct(y * 12).toFixed(2)}%">${y}</span>`).join('')}</div>
    <div class="jr-tracks">${J.map((s, i) => `<button type="button" class="jr-clip" data-i="${i}" aria-label="${esc(s.company)}, ${esc(s.when)}" style="--c:var(--${s.label});left:${pct(s.a).toFixed(2)}%;width:calc(${(pct(s.b) - pct(s.a)).toFixed(2)}% - 3px);top:calc(${s.row}*(var(--th) + 4px));height:var(--th)"><span>${esc(s.company)}</span></button>`).join('')}</div><div class="jr-head"></div></div><div class="jr-stop"></div>`;
  const map = root.querySelector('.jr-map'), tracks = root.querySelector('.jr-tracks'), head = root.querySelector('.jr-head'), stop = root.querySelector('.jr-stop'), clips = $$('.jr-clip', root);
  /* a clip carries the whole name, or as much of it as makes sense, or nothing */
  const named = (c, i) => { const t = c.firstChild, n = J[i].company; c.classList.remove('bare'); c.classList.toggle('bare', ![n, n.split(' · ')[0], n.includes(' · ') ? n : n.split(' ')[0]].some(v => { t.textContent = v; return t.scrollWidth <= t.clientWidth; })); };
  const size = () => { const th = innerWidth < 700 ? 38 : 46; map.style.setProperty('--th', th + 'px'); tracks.style.height = rows * (th + 4) + 6 + 'px'; clips.forEach(named); }; size(); addEventListener('resize', size);

  const words = s => {
    const line = s.films.length || s.pics.length ? [s.kind, s.when, (s.tags || []).join(', ')] : [];
    return `<h3>${esc(s.company).replace(' · ', '<br>')}</h3><p class="role">${esc(s.role)}</p><p>${esc(s.desc)}</p>${s.side ? `<p><a href="${esc(s.side.href)}">${esc(s.side.label)}</a></p>` : ''}${line.length ? `<p class="tags">${esc(line.join('. '))}</p>` : ''}`;
  };
  /* every stop gets the height of the longest one, so the page below holds still while the years play */
  const level = () => {
    const card = stop.querySelector('.jr-text'), probe = document.createElement('div'); if (!card) return; probe.className = 'jr-text'; probe.style.cssText = `position:absolute;visibility:hidden;min-height:0;width:${card.offsetWidth}px`; root.appendChild(probe);
    let tall = 0; J.forEach(s => { probe.innerHTML = words(s); tall = Math.max(tall, probe.offsetHeight); }); probe.remove(); stop.style.setProperty('--tall', tall + 'px');
  };

  let now = -1;
  function pick(i) {
    if (i === now || !J[i]) return; now = i; const s = J[i]; tick();
    clips.forEach((c, k) => c.classList.toggle('on', k === i));
    const pics = s.films.length ? s.films.slice(0, 3).map(v => `<button type="button" data-v="${v.i}" aria-label="Play ${esc(v.title)}"><span class="frame">${strip(v)}<span class="go">Play</span></span></button>`).join('')
      : s.pics.length ? s.pics.slice(0, 3).map(p => `<span class="frame"><span class="strip" style="--n:1;--ar:1"><img src="${esc(p)}" alt="" loading="lazy"></span></span>`).join('')
      : `<div class="jr-slate"><dl><div><dt>Kind</dt><dd>${esc(s.kind)}</dd></div><div><dt>Shot</dt><dd>${esc(s.when)}</dd></div><div><dt>Kit</dt><dd>${esc((s.tags || []).join(', '))}</dd></div></dl></div>`;
    stop.innerHTML = `<div class="jr-text" style="--c:var(--${s.label})">${words(s)}</div><div class="jr-pics">${pics}</div>`;
    stop.querySelectorAll('.jr-pics .frame').forEach(sharpen);
  }
  const x = new Tween(0, 2600); let auto = false;
  const paint = () => {
    const W = map.clientWidth, px = x.v / 100 * W, m = Math.floor(from + x.v / 100 * span + .02), when = m >= today - 1 ? 'Now' : `${MONTHS[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}`, half = when.length * 4.1 + 10;
    head.style.transform = `translateX(${px.toFixed(1)}px)`; head.style.setProperty('--nudge', `${clamp(half - px, 0, half) - clamp(px + half - W, 0, half)}px`);
    head.dataset.when = when;
  };
  /* the job at this moment: the clip under the pointer, else whichever started last and was still running */
  const at = (p, y) => {
    const m = from + p / 100 * span; if (y != null) { const th = clips[0].offsetHeight + 4, r = Math.floor(y / th), hit = J.findIndex(s => s.row === r && m >= s.a && m < s.b); if (hit >= 0) return hit; }
    let best = -1; J.forEach((s, i) => { if (m >= s.a && m < s.b) best = i; }); if (best < 0) J.forEach((s, i) => { if (m >= s.a) best = i; }); return Math.max(0, best);
  };
  const wake = ticker(t => { const live = x.step(t); paint(); if (auto) pick(at(x.v)); return live; });
  const move = e => { if (cutting()) return; auto = false; const b = map.getBoundingClientRect(), p = clamp((e.clientX - b.left) / b.width) * 100; x.set(p); wake(); pick(at(p, e.clientY - tracks.getBoundingClientRect().top)); };
  map.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) move(e); }); map.addEventListener('pointerdown', move);
  clips.forEach((c, i) => c.addEventListener('focus', () => { if (!c.matches(':focus-visible')) return; auto = false; x.set(pct((J[i].a + J[i].b) / 2)); wake(); pick(i); }));
  stop.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { const v = D.videos[+b.dataset.v]; play(v, b.querySelector('.frame'), J[now].films); } });

  /* the first time it is seen, it plays through to today */
  x.set(calm() ? 100 : 0); paint(); pick(calm() ? J.length - 1 : 0); level(); addEventListener('resize', level); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { size(); level(); });
  if (!calm()) once(map, () => { auto = true; x.to(99.6, 3200); wake(); }, '-25% 0px');
}
