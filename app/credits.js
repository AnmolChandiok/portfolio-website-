/* The end. LET'S TALK in letters that stretch, every way to reach Anmol, and, for whoever asks for it,
   a poster of the visit: how long they stayed in each part of the page, with their own name set the way his is. */
import { $, $$, esc, clamp, calm, near, toast, timecode, store, Tween, ticker, touchy, cutting } from './util.js';
import { D, HEX } from './data.js';
import { letter, natural, drawWord } from './type.js';
import { session, visits, watched, glide } from './timeline.js';
import { saveImage } from './wrap.js';
import { ding, tick } from './sound.js';

/* the headline: the letter under the pointer takes the room and the others squeeze up */
function talk(text) {
  const root = $('talk'), rows = text.toUpperCase().replace(/[‘’]/g, "'").replace(/[^A-Z0-9 '!?&]/g, '').split(' ').filter(Boolean), L = [];
  rows.forEach((w, r) => [...w].forEach((ch, i) => { const el = document.createElement('span'); el.className = 'ltr'; el.innerHTML = '<svg aria-hidden="true"><path/></svg>'; root.appendChild(el); L.push({ el, ch, r, i, path: el.querySelector('path'), w: new Tween(calm() ? 1 : 0, 700) }); }));
  root.setAttribute('aria-hidden', 'true');
  const draw = () => {
    const W = root.clientWidth, H = root.clientHeight, stack = W < 640; if (!W) return;
    const lines = stack ? rows.map((_, r) => L.filter(l => l.r === r)) : [L], lead = stack ? 14 : 0, h = (H - lead * (lines.length - 1)) / lines.length, gap = Math.max(4, W * .006);
    lines.forEach((line, k) => {
      const nat = line.map(l => Math.max(natural(l.ch), l.ch === "'" ? .2 : .34) * Math.max(.001, l.w.v)), word = stack ? 0 : h * .3, breaks = stack ? 0 : rows.length - 1, avail = W - gap * (line.length - 1) - word * breaks, sum = nat.reduce((a, b) => a + b, 0); let x = 0;
      line.forEach((l, j) => { if (!stack && j && l.i === 0) x += word; const w = avail * nat[j] / sum; l.el.style.cssText = `transform:translate(${x.toFixed(1)}px,${(k * (h + lead)).toFixed(1)}px);width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`; l.path.setAttribute('d', w > 3 ? letter(l.ch, w, h).d : ''); x += w + gap; });
    });
  };
  const wake = ticker(now => { let live = false; L.forEach(l => { if (l.w.step(now)) live = true; }); draw(); return live; });
  new ResizeObserver(draw).observe(root); draw();
  let on = -1; const pick = i => { if (i === on) return; on = i; L.forEach((l, k) => { const d = Math.abs(k - i); l.w.to(i < 0 ? 1 : d === 0 ? 2.5 : d === 1 ? 1.1 : .74, 520); }); if (i >= 0) tick(); wake(); };
  root.addEventListener('pointermove', e => { const el = e.target.closest('.ltr'); if (el && !cutting()) pick(L.findIndex(l => l.el === el)); }); root.addEventListener('pointerleave', () => { if (!cutting()) pick(-1); });
  if (!calm()) { const io = near(root, v => { if (v) { io.disconnect(); L.forEach((l, i) => setTimeout(() => { l.w.to(1, 760); wake(); }, i * 55)); } }, '-12% 0px'); }
}

function ways() {
  const ph = D.phone.replace(/\D/g, ''), handle = '@' + D.instagram.replace(/\/+$/, '').split('/').pop(), list = [];
  if (ph) list.push(['WhatsApp or call', D.phone, `https://wa.me/${ph}`]);
  if (D.email) list.push(['Email', D.email, `mailto:${D.email}`, 'Copy']);
  if (D.instagram) list.push(['Instagram', handle, D.instagram]);
  if (D.social.linkedin) list.push(['LinkedIn', 'Anmol Chandiok', D.social.linkedin]);
  $('ways').innerHTML = list.map(([n, t, u, copy]) => `<div><p>${n}</p><a class="link" href="${esc(u)}"${/^mailto/.test(u) ? '' : ' target="_blank" rel="noopener"'}>${esc(t)}</a>${copy ? `<button type="button" data-copy="${esc(t)}">${copy}</button>` : ''}</div>`).join('') + '<p class="free"><i aria-hidden="true"></i>Available for work</p>';
  $('ways').addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (!b) return; const done = () => { b.textContent = 'Copied'; ding(); setTimeout(() => { b.textContent = 'Copy'; }, 1800); }; navigator.clipboard ? navigator.clipboard.writeText(b.dataset.copy).then(done, () => toast(b.dataset.copy)) : toast(b.dataset.copy); });
}

/* ---- the poster ---- */
const nameOf = () => $('your-name').value.trim() || 'You';
const say = s => { const m = Math.floor(s / 60), r = Math.round(s % 60); return m ? `${m} ${m === 1 ? 'minute' : 'minutes'}${r ? ` and ${r} seconds` : ''}` : `${r} seconds`; };
function poster() {
  const cv = $('yours-card'), c = cv.getContext('2d'), W = cv.width, H = cv.height, P = 84, wide = W - 2 * P, ink = '#121214', v = visits().filter(x => x.ms > 400), total = v.reduce((a, x) => a + x.ms, 0) / 1000;
  const text = (s, x, y, size, weight = 500, face = 'Libre Franklin', color = ink) => { c.fillStyle = color; c.font = `${weight} ${size}px "${face}", sans-serif`; c.fillText(s, x, y); return c.measureText(s).width; };
  c.fillStyle = '#F5F5F6'; c.fillRect(0, 0, W, H); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const name = nameOf(), rows = name.length > 6 ? [name.slice(0, Math.ceil(name.length / 2)), name.slice(Math.ceil(name.length / 2))] : [name], lead = 30, rh = rows.length > 1 ? 250 : 420, top = 190; text('Cut by', P, 124, 32);
  rows.forEach((r, i) => drawWord(c, r, P, top + i * (rh + lead), wide, rh, { gap: 12 }));

  /* their timeline: every section as long as they stayed in it */
  const y0 = 880, th = 26; let x = P; v.forEach(s => { const w = wide * s.ms / 1000 / (total || 1), cs = s.colors.map(k => k === 'text' ? ink : HEX[k] || HEX.sand); cs.forEach((col, i) => { c.fillStyle = col; c.fillRect(x + i * w / cs.length, y0, Math.max(1, w / cs.length - (i === cs.length - 1 ? 4 : 0)), th); }); x += w; });
  c.fillStyle = '#FF4A1C'; c.fillRect(P + wide - 4, y0 - 22, 5, th + 44); const long = [...v].sort((a, b) => b.ms - a.ms)[0]; if (long) text(`Longest in ${long.name}`, P, y0 - 26, 28, 400, 'Libre Franklin', '#5E5E67');

  const facts = [[timecode(total), 'on the page'], session.beat ? [`${session.beat.hits}/${session.beat.of}`, 'on the beat'] : session.cuts ? [String(session.cuts), session.cuts === 1 ? 'cut with the razor' : 'cuts with the razor'] : [`${Math.round(watched() * 100)}%`, 'of the page watched']];
  let fx = P; facts.forEach(([n, t]) => { const a = text(n, fx, 1066, 52, 600, 'Science Gothic'), b = text(t, fx, 1110, 27, 400, 'Libre Franklin', '#5E5E67'); fx += Math.max(a, b) + 48; });
  const own = session.bucket && session.bucket(); if (own) c.drawImage(own, W - P - 270, 976, 320, 320);
  text('anmol.dpdns.org', P, H - 84, 30);
}

export default function credits() {
  talk((D.content.contact && D.content.contact.headline) || "Let's talk"); ways();
  const input = $('your-name'), card = $('yours'), opener = $('yours-open'), words = () => {
    const s = visits().reduce((a, x) => a + x.ms, 0) / 1000, long = [...visits()].sort((a, b) => b.ms - a.ms)[0];
    $('yours-text').textContent = `You have been here for ${say(s)}${long && s > 20 ? `, longest in ${long.name}` : ''}. ${session.cuts ? `You made ${session.cuts} ${session.cuts === 1 ? 'cut' : 'cuts'} along the way. ` : ''}Put your name on it and keep the poster.`;
  };
  input.value = store.get('name', ''); input.addEventListener('input', () => { store.set('name', input.value.trim()); poster(); });
  let id = 0; const live = () => { words(); poster(); clearInterval(id); id = setInterval(() => { words(); if (document.activeElement !== input) poster(); }, 2000); };
  opener.addEventListener('click', () => { const show = card.hidden; card.hidden = !show; opener.setAttribute('aria-expanded', show); opener.textContent = show ? 'Put the poster away' : 'Make a poster of your visit'; clearInterval(id); if (!show) return; live(); requestAnimationFrame(() => glide(() => card.getBoundingClientRect().top + scrollY)); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!card.hidden) poster(); });
  const file = () => `cut-by-${nameOf().replace(/[^\w]+/g, '-').toLowerCase()}.png`;
  $('yours-save').addEventListener('click', () => { poster(); saveImage($('yours-card'), file(), 'My cut of anmol.dpdns.org'); ding(); });
  if (!touchy && navigator.share && navigator.canShare) { const probe = new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' }); if (navigator.canShare({ files: [probe] })) { const b = $('yours-share'); b.hidden = false; b.addEventListener('click', () => { poster(); $('yours-card').toBlob(bl => navigator.share({ files: [new File([bl], file(), { type: 'image/png' })], text: 'My cut of anmol.dpdns.org' }).catch(() => {})); }); } }
}
