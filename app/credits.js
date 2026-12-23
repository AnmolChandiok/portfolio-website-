/* The end. LET'S TALK as playable letters, every way to reach Anmol, and the visitor's own cut:
   a poster of how long they stayed in each part of the page, with their name set the same way his is. */
import { $, $$, esc, clamp, calm, near, toast, timecode, store, Tween, ticker, touchy } from './util.js';
import { D, HEX } from './data.js';
import { letter, natural, drawWord } from './type.js';
import { session, visits, watched } from './timeline.js';
import { saveImage } from './wrap.js';
import { ding, tick } from './sound.js';

const TINTS = ['mango', 'mint', 'rose', 'sky', 'violet'];

/* the headline: same clips as the name at the top; the one under the pointer takes the room */
function talk(text) {
  const root = $('talk'), rows = text.toUpperCase().replace(/[\u2018\u2019]/g, "'").replace(/[^A-Z0-9 '!?&]/g, '').split(' ').filter(Boolean), L = [];
  rows.forEach((w, r) => [...w].forEach((ch, i) => { const el = document.createElement('span'); el.className = 'ltr'; el.style.setProperty('--c', `var(--${TINTS[(i * 2 + r * 3) % 5]})`); el.innerHTML = '<svg aria-hidden="true"><path/></svg>'; root.appendChild(el); L.push({ el, ch, r, i, path: el.querySelector('path'), w: new Tween(calm() ? 1 : 0, 700) }); }));
  root.setAttribute('aria-hidden', 'true');
  const draw = () => {
    const W = root.clientWidth, H = root.clientHeight, stack = W < 700, gap = 5; if (!W) return;
    const lines = stack ? rows.map((_, r) => L.filter(l => l.r === r)) : [L], h = (H - gap * (lines.length - 1)) / lines.length;
    lines.forEach((line, k) => {
      const nat = line.map(l => Math.max(natural(l.ch), l.ch === "'" ? .2 : .34) * Math.max(.001, l.w.v)), word = stack ? 0 : W * .022, breaks = stack ? 0 : rows.length - 1, avail = W - gap * (line.length - 1) - word * breaks, sum = nat.reduce((a, b) => a + b, 0); let x = 0;
      line.forEach((l, j) => { if (!stack && j && l.i === 0) x += word; const w = avail * nat[j] / sum, s = Math.min(w * .07, 14), p = Math.min(h * .06, 14); l.el.style.cssText = `--c:${l.el.style.getPropertyValue('--c')};transform:translate(${x.toFixed(1)}px,${(k * (h + gap)).toFixed(1)}px);width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`; l.path.setAttribute('d', w > 4 ? letter(l.ch, w - 2 * s, h - 2 * p).d : ''); l.path.setAttribute('transform', `translate(${s.toFixed(1)},${p.toFixed(1)})`); l.x = x; l.pw = w; x += w + gap; });
    });
  };
  const wake = ticker(now => { let live = false; L.forEach(l => { if (l.w.step(now)) live = true; }); draw(); return live; });
  new ResizeObserver(draw).observe(root); draw();
  let on = -1; const pick = i => { if (i === on) return; on = i; L.forEach((l, k) => { const d = Math.abs(k - i); l.w.to(i < 0 ? 1 : d === 0 ? 2.5 : d === 1 ? 1.15 : .72, 520); }); if (i >= 0) tick(); wake(); };
  root.addEventListener('pointermove', e => { const el = e.target.closest('.ltr'); if (el) pick(L.findIndex(l => l.el === el)); }); root.addEventListener('pointerleave', () => pick(-1));
  if (!calm()) { const io = near(root, v => { if (v) { io.disconnect(); L.forEach((l, i) => setTimeout(() => { l.w.to(1, 760); wake(); }, i * 55)); } }, '-12% 0px'); }
}

function ways() {
  const ph = D.phone.replace(/\D/g, ''), handle = '@' + D.instagram.replace(/\/+$/, '').split('/').pop(), list = [];
  if (ph) list.push(['WhatsApp or call', D.phone, `https://wa.me/${ph}`, 'mint']);
  if (D.email) list.push(['Email', D.email, `mailto:${D.email}`, 'mango', 'Copy']);
  if (D.instagram) list.push(['Instagram', handle, D.instagram, 'rose']);
  if (D.social.linkedin) list.push(['LinkedIn', 'Anmol Chandiok', D.social.linkedin, 'sky']);
  $('ways').innerHTML = list.map(([n, t, u, c, copy]) => `<div class="way" style="--c:var(--${c})"><b>${n}</b><a class="main" href="${esc(u)}"${/^mailto/.test(u) ? '' : ' target="_blank" rel="noopener"'}>${esc(t)}</a>${copy ? `<button type="button" data-copy="${esc(t)}">${copy}</button>` : ''}</div>`).join('');
  $('ways').addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (!b) return; const done = () => { b.textContent = 'Copied'; ding(); setTimeout(() => { b.textContent = 'Copy'; }, 1800); }; navigator.clipboard ? navigator.clipboard.writeText(b.dataset.copy).then(done, () => toast(b.dataset.copy)) : toast(b.dataset.copy); });
}

/* ---- the poster ---- */
const nameOf = () => $('your-name').value.trim() || 'You';
const say = s => { const m = Math.floor(s / 60), r = Math.round(s % 60); return m ? `${m} ${m === 1 ? 'minute' : 'minutes'}${r ? ` and ${r} seconds` : ''}` : `${r} seconds`; };
function poster() {
  const cv = $('yours-card'), c = cv.getContext('2d'), W = cv.width, H = cv.height, P = 54, v = visits().filter(x => x.ms > 400), total = v.reduce((a, x) => a + x.ms, 0) / 1000;
  c.fillStyle = '#F1F1F2'; c.fillRect(0, 0, W, H); c.fillStyle = '#121214'; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.font = '600 32px "Libre Franklin", sans-serif'; c.fillText('Cut by', P, 88);
  const name = nameOf(), rows = name.length > 6 ? [name.slice(0, Math.ceil(name.length / 2)), name.slice(Math.ceil(name.length / 2))] : [name], g = 9, box = 560, rh = (box - g * (rows.length - 1)) / rows.length;
  rows.forEach((r, i) => drawWord(c, r, P, 116 + i * (rh + g), W - 2 * P, rh, { gap: g, blocks: [0, 1, 2, 3, 4].map(k => HEX[TINTS[(k * 2 + i * 3) % 5]]), radius: 12, inset: 22 }));

  /* their timeline: each section as long as they stayed in it, on as many tracks as it needs */
  const y0 = 752, th = 74; c.fillStyle = '#121214'; c.font = '600 32px "Libre Franklin", sans-serif'; c.fillText('Time spent in each part of the page', P, y0 - 20);
  const three = [0, 1, 2], per = total / 3 || 1; let used = 0, row = 0, x = P; const wide = W - 2 * P, scale = wide / per;
  v.forEach(s => { let left = s.ms / 1000; while (left > .01 && row < 3) { const room = per - used, take = Math.min(left, room), w = take * scale; const cs = s.colors.map(k => k === 'text' ? '#121214' : HEX[k] || HEX.sand); cs.forEach((col, i) => { c.fillStyle = col; const cw = w / cs.length; c.beginPath(); c.roundRect ? c.roundRect(x + i * cw, y0 + row * (th + 8), Math.max(1, cw - 3), th, 7) : c.rect(x + i * cw, y0 + row * (th + 8), Math.max(1, cw - 3), th); c.fill(); });
    if (w > 96) { c.save(); c.beginPath(); c.rect(x, y0 + row * (th + 8), w - 8, th); c.clip(); c.font = '700 26px "Science Gothic", sans-serif'; const tw = c.measureText(s.name).width; if (cs.length > 1) { c.fillStyle = '#fff'; c.fillRect(x + 10, y0 + row * (th + 8) + 20, tw + 16, 36); } c.fillStyle = s.colors[0] === 'text' ? '#fff' : '#121214'; c.fillText(s.name, x + 18, y0 + row * (th + 8) + 47); c.restore(); }
    x += w; used += take; left -= take; if (used >= per - .01) { row++; used = 0; x = P; } } });

  /* the numbers */
  const facts = [[timecode(total), 'on the page'], [String(session.cuts), session.cuts === 1 ? 'cut with the razor' : 'cuts with the razor']]; if (session.beat) facts.push([`${session.beat.hits}/${session.beat.of}`, 'on the beat']); else facts.push([`${Math.round(watched() * 100)}%`, 'of the page watched']);
  const own = session.bucket && session.bucket(); let run = P; facts.forEach(([n, t], i) => { const fx = own ? P : run, fy = own ? 1062 + i * 84 : 1130; c.fillStyle = '#121214'; c.font = `900 ${own ? 50 : 58}px "Science Gothic", sans-serif`; c.fillText(n, fx, fy); const nw = c.measureText(n).width; run += Math.max(nw, 230) + 56; c.font = '600 28px "Libre Franklin", sans-serif'; c.fillText(t, own ? fx + nw + 18 : fx, own ? fy - 4 : fy + 42); });
  if (own) c.drawImage(own, W - P - 330, 986, 360, 360);
  c.fillStyle = '#121214'; c.font = '700 30px "Science Gothic", sans-serif'; c.fillText('anmol.dpdns.org', P, H - 40);
}

function roll() {
  const films = [...new Set(D.videos.map(v => v.client).filter(Boolean).map(s => s.replace(/^Squares/, 'Square')))], who = [...new Set([...D.clients, ...films])].slice(0, 8);
  const rows = [['Shot, cut, animated and wrapped by', D.content.nav && D.content.nav.brand || 'Anmol Chandiok'], ['With', who.join(', ')], ['Trained at', (D.journey.find(j => /train/i.test(j.kind)) || {}).company], ['Edited on', 'After Effects, Premiere Pro, DaVinci Resolve'], ['Filmed around', 'Delhi NCR'], ['Letters', 'Science Gothic, Libre Franklin and Anek Devanagari'], ['Razor operated by', '<span id="roll-you">You</span>']];
  $('roll').innerHTML = `<dl>${rows.filter(r => r[1]).map(([a, b]) => `<dt>${a}</dt><dd>${/<span/.test(b) ? b : esc(b)}</dd>`).join('')}</dl>`;
}

export default function credits() {
  talk((D.content.contact && D.content.contact.headline) || "Let's talk"); ways(); roll();
  const input = $('your-name'), text = () => {
    const s = visits().reduce((a, x) => a + x.ms, 0) / 1000, long = [...visits()].sort((a, b) => b.ms - a.ms)[0];
    $('yours-text').textContent = `You have been here for ${say(s)}${long && s > 20 ? `, longest in ${long.name}` : ''}. ${session.cuts ? `You made ${session.cuts} ${session.cuts === 1 ? 'cut' : 'cuts'} along the way. ` : ''}Put your name on it and keep the poster.`;
  };
  input.value = store.get('name', ''); const refresh = () => { poster(); $('roll-you').textContent = nameOf() + (session.cuts ? `, ${session.cuts} ${session.cuts === 1 ? 'cut' : 'cuts'}` : ''); };
  input.addEventListener('input', () => { store.set('name', input.value.trim()); refresh(); });
  let id = 0; const go = () => { text(); refresh(); };
  near($('yours'), v => { clearInterval(id); if (v) { go(); id = setInterval(() => { text(); if (document.activeElement !== input) refresh(); }, 2000); } }, '200px 0px');
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
  const file = () => `cut-by-${nameOf().replace(/[^\w]+/g, '-').toLowerCase()}.png`;
  $('yours-save').addEventListener('click', () => { refresh(); saveImage($('yours-card'), file(), 'My cut of anmol.dpdns.org'); ding(); });
  if (!touchy && navigator.share && navigator.canShare) { const probe = new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' }); if (navigator.canShare({ files: [probe] })) { const b = $('yours-share'); b.hidden = false; b.addEventListener('click', () => { refresh(); $('yours-card').toBlob(bl => navigator.share({ files: [new File([bl], file(), { type: 'image/png' })], text: 'My cut of anmol.dpdns.org' }).catch(() => {})); }); } }
}
