/* The work: one strip of film, every film in its true shape, all at one height.
   With a mouse the screen holds still and the page scroll pulls the strip past the playhead; on a phone you swipe it.
   Only the film under the playhead is lit and named, and the playhead's place in it picks the frame. */
import { $, $$, esc, clamp, calm, touchy } from './util.js';
import { D, strip, sharpen } from './data.js';
import { glide } from './timeline.js';
import { tick } from './sound.js';

const PULL = 2;   // how far the strip travels for every pixel scrolled

export function work({ play }) {
  const sec = $('work'), pin = sec.firstElementChild, track = $('reel'), grid = $('grid'), tabs = $('tabs'), low = tabs.parentNode;
  if (!D.videos.length) { sec.hidden = true; return; }
  sec.dataset.colors = D.videos.map(v => v.label).join(',');
  const roomy = matchMedia('(hover:hover) and (min-width:861px) and (min-height:460px)'), head = document.createElement('span'); head.className = 'film-head'; pin.appendChild(head);

  const films = D.videos.map(v => {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'film'; el.style.setProperty('--ar', v.ar.toFixed(4));
    el.innerHTML = `<span class="frame">${strip(v)}</span><span class="cap"><b>${esc(v.short)}</b> <span>${esc([v.client, v.did].filter(Boolean).join(', ') || v.category)}</span></span>`;
    const f = { v, el, frame: el.firstChild, k: 0, x: 0, w: 0 };
    el.addEventListener('click', () => play(v, f.frame, live.map(f => f.v)));
    el.addEventListener('focus', () => { if (el.matches(':focus-visible') && mode === 'pinned') glide(sec.offsetTop + (f.x + f.w / 2 - live[0].x) / span() * (sec.offsetHeight - innerHeight), 420); });
    const own = el.querySelector('video'); if (own) own.addEventListener('loadedmetadata', () => { if (own.videoWidth) { const r = own.videoWidth / own.videoHeight; el.style.setProperty('--ar', r); el.querySelector('.strip').style.setProperty('--ar', r); layout(); } });
    grid.appendChild(el); return f;
  });

  /* ---- layout ---- */
  let live = films, mode = '', travel = 0, now = null, mouse = null;
  const span = () => live.at(-1).x + live.at(-1).w - live[0].x;
  function layout() {
    mode = calm() && !touchy ? 'wall' : roomy.matches ? 'pinned' : 'swipe'; live = films.filter(f => !f.el.hidden);
    ['wall', 'pinned', 'swipe'].forEach(m => sec.classList.toggle(m, m === mode)); sec.toggleAttribute('data-flush', mode === 'pinned');
    if (mode === 'pinned') { if (low.parentNode !== pin) pin.append(low); } else { sec.style.height = track.style.transform = ''; travel = 0; if (low.parentNode === pin) grid.before(low); }   // the filter sits under a strip that is pulled, and above one that is swiped
    live.forEach(f => { f.x = f.el.offsetLeft; f.w = f.el.offsetWidth; });   // measured from the strip when it is pulled, from the scroller when it is swiped
    if (mode === 'pinned') {
      travel = Math.max(0, track.offsetWidth - pin.clientWidth); sec.style.height = `${Math.round(innerHeight + travel / PULL)}px`;
      const r = live[0].frame.getBoundingClientRect(), p = pin.getBoundingClientRect(); head.style.top = `${(r.top - p.top - 8).toFixed(1)}px`; head.style.height = `${(r.height + 16).toFixed(1)}px`;
    }
    place();
  }

  /* ---- the film under the playhead ---- */
  function light(at) {
    const far = f => Math.max(f.x - at, at - f.x - f.w, 0), f = live.reduce((a, b) => far(b) < far(a) ? b : a), k = clamp(Math.floor((at - f.x) / f.w * f.v.n), 0, f.v.n - 1);
    if (f !== now) {
      if (now) { now.el.classList.remove('now'); if (now.clip) { now.clip.remove(); now.clip = null; } } now = f; f.el.classList.add('now');
      if (f.v.previewMode === 'clip' && f.v.preview && !calm()) { f.clip = Object.assign(document.createElement('video'), { src: f.v.preview, muted: true, loop: true, autoplay: true, playsInline: true, className: 'clip-video' }); f.frame.appendChild(f.clip); f.clip.play().catch(() => {}); }   // a silent clip uploaded from the admin page beats stills
    }
    if (k !== f.k) { f.k = k; f.frame.style.setProperty('--f', k); tick(); }
  }
  let q = 0; const queue = () => { if (!q) q = requestAnimationFrame(place); };
  function place() {
    q = 0; if (!live.length) return;
    if (mode === 'pinned') {
      const r = sec.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 400) return;
      const p = travel ? clamp(-r.top / Math.max(1, r.height - innerHeight)) : 0, x = -p * travel, at = mouse != null ? mouse - x : live[0].x + span() * p;
      track.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`; head.style.transform = `translateX(${(at + x).toFixed(1)}px)`; light(at);
    } else if (mode === 'swipe') light(grid.scrollLeft + grid.clientWidth / 2);
  }
  addEventListener('scroll', () => { if (mode !== 'pinned') return; mouse = null; head.classList.remove('free'); queue(); }, { passive: true });
  grid.addEventListener('scroll', queue, { passive: true });
  /* a real move of the mouse over the strip takes the playhead along; scrolling gives it back */
  let lx = 0, ly = 0;
  pin.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || mode !== 'pinned' || (e.clientX === lx && e.clientY === ly)) return; lx = e.clientX; ly = e.clientY;
    const over = !!e.target.closest('.film'); mouse = over ? e.clientX : null; head.classList.toggle('free', over); if (over) queue();
  });

  /* ---- one word per kind of work ---- */
  const cats = [{ name: 'All', count: D.videos.length }, ...D.cats.filter(c => c.count)];
  tabs.innerHTML = cats.map(c => `<button type="button" class="tab" aria-pressed="${c.name === 'All'}" data-cat="${esc(c.name)}">${c.name === 'All' ? 'All' : esc(c.name)}<sup>${c.count}</sup></button>`).join('');
  const only = c => {
    const pick = cats.some(x => x.name === c) ? c : 'All'; mouse = null;
    $$('.tab', tabs).forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === pick)); films.forEach(f => { f.el.hidden = pick !== 'All' && f.v.category !== pick; });
    grid.scrollLeft = 0; layout(); $('work-count').textContent = `${live.length} films`;
  };
  tabs.addEventListener('click', e => { const b = e.target.closest('.tab'); if (!b) return; const inside = mode === 'pinned' && scrollY > sec.offsetTop; only(b.dataset.cat); if (inside) glide(sec.offsetTop, 500); });
  document.addEventListener('click', e => { const a = e.target.closest('[data-filter]'); if (a) only(a.dataset.filter); });

  layout(); let w = innerWidth, h = innerHeight; addEventListener('resize', () => { if (innerWidth !== w || Math.abs(innerHeight - h) > 90 || mode === 'pinned') { w = innerWidth; h = innerHeight; layout(); } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);

  /* sharp frames as the films come near */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { sharpen(e.target); io.unobserve(e.target); } }), { rootMargin: '300px 500px' });
  films.forEach(f => io.observe(f.el));
}
