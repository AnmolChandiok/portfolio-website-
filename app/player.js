/* The player. A film opens out of the clip that was pressed, and the next one is always lined up.
   J, K and L do what they do in every editing program: back, pause, forward. */
import { $, $$, esc, calm, clamp } from './util.js';
import { strip } from './data.js';
import { session } from './timeline.js';

const box = $('player'), media = $('p-media'), lane = $('p-lane'), next = $('p-next');
const framed = (() => { try { return self !== top; } catch (e) { return true; } })();
let list = [], cur = null, back = null, frame = null, time = 0, state = -1, nextT = 0;

const OUT = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 9l6-6M4 3h5v5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const say = (func, args = []) => { if (frame && frame.contentWindow) frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); };

/* the pressed clip grows into the player where the browser can do it, otherwise it simply opens */
function morph(from, change) {
  if (!document.startViewTransition || calm()) { change(); return Promise.resolve(); }
  if (from) from.style.viewTransitionName = 'film';
  const t = document.startViewTransition(() => { if (from) from.style.viewTransitionName = ''; change(); media.style.viewTransitionName = 'film'; });
  return t.finished.catch(() => {}).then(() => { media.style.viewTransitionName = ''; });
}

function show(v) {
  cur = v; frame = null; time = 0; state = -1; hideNext(); session.plays++;
  box.style.setProperty('--ar', v.ar); box.style.setProperty('--c', `var(--${v.label})`);
  media.innerHTML = strip(v, { large: true, eager: true });
  $('p-title').textContent = v.short;
  $('p-meta').textContent = [v.client && 'for ' + v.client, v.did, v.category, v.year, v.duration].filter(Boolean).join(', ');
  const url = v.externalUrl || (v.youtube ? 'https://www.youtube.com/watch?v=' + v.id : v.src);
  $('p-links').innerHTML = [
    url && v.type !== 'file' ? `<a href="${esc(url)}" target="_blank" rel="noopener">${v.type === 'external' ? 'Open link' : 'YouTube'} ${OUT}</a>` : '',
    v.instagramUrl ? `<a href="${esc(v.instagramUrl)}" target="_blank" rel="noopener">Instagram ${OUT}</a>` : '',
    v.projectFile ? `<a href="${esc(v.projectFile)}" target="_blank" rel="noopener">Project file ${OUT}</a>` : ''
  ].join('');
  $$('.lane', lane).forEach(b => {
    const here = b._v === v; b.setAttribute('aria-current', here);
    if (here) lane.scrollTo({ left: b.offsetLeft - lane.clientWidth / 2 + b.offsetWidth / 2, behavior: calm() ? 'auto' : 'smooth' });
  });
}

function load(v) {
  if (cur !== v || !box.open) return;
  if (v.type === 'file' && v.src) {
    media.innerHTML = `<video src="${esc(v.src)}" controls autoplay playsinline></video>`;
    media.firstChild.addEventListener('ended', queueNext);
  } else if (!v.youtube || framed) {
    const url = v.externalUrl || 'https://www.youtube.com/watch?v=' + v.id;
    media.insertAdjacentHTML('beforeend', `<a class="btn p-out" href="${esc(url)}" target="_blank" rel="noopener">Watch on ${v.type === 'external' ? 'its own page' : 'YouTube'} ${OUT}</a>`);
  } else {
    const q = new URLSearchParams({ autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1, enablejsapi: 1, origin: location.origin });
    if (+v.start) q.set('start', +v.start);
    const f = frame = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?${q}`; f.title = v.title;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
    f.addEventListener('load', () => { if (frame === f) f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); });
    media.appendChild(f);
  }
}

export function play(v, from, films) {
  list = films && films.length ? films : [v]; back = document.activeElement;
  lane.replaceChildren(...list.map(f => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lane'; b._v = f;
    b.style.cssText = `--c:var(--${f.label});--ar:${f.ar}`; b.setAttribute('aria-label', 'Play ' + f.title);
    b.innerHTML = `<span class="frame">${strip(f)}</span>`; b.addEventListener('click', () => step(0, f)); return b;
  }));
  $('p-row').hidden = list.length < 2;
  morph(from, () => { box.showModal(); document.documentElement.classList.add('locked'); show(v); }).then(() => load(v));
}

function step(d, to) {
  const v = to || list[(list.indexOf(cur) + d + list.length) % list.length];
  if (v && v !== cur) { show(v); load(v); }
}

function close() {
  hideNext();
  morph(null, () => { media.replaceChildren(); frame = null; cur = null; box.close(); document.documentElement.classList.remove('locked'); });
  if (back && back.isConnected) back.focus({ preventScroll: true });
}

/* what plays next, with a moment to say no */
function queueNext() {
  if (list.length < 2 || !box.open) return;
  const v = list[(list.indexOf(cur) + 1) % list.length];
  next.hidden = false; next.style.setProperty('--c', `var(--${v.label})`);
  $('p-next-name').textContent = v.short; $('p-next-frame').innerHTML = strip(v, { eager: true });
  nextT = setTimeout(() => step(0, v), 5000);
}
function hideNext() { clearTimeout(nextT); next.hidden = true; }

export function player() {
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });
  $('p-close').addEventListener('click', close);
  $('p-stage').addEventListener('click', e => { if (e.target === e.currentTarget) close(); });
  $('p-prev').addEventListener('click', () => step(-1)); $('p-fwd').addEventListener('click', () => step(1));
  $('p-stay').addEventListener('click', hideNext); $('p-go').addEventListener('click', () => step(1));

  addEventListener('message', e => {
    if (!frame || e.source !== frame.contentWindow) return;
    let m; try { m = JSON.parse(e.data); } catch (x) { return; }
    const i = m.info; if (i == null) return;
    if (typeof i.currentTime === 'number') time = i.currentTime;
    const s = typeof i === 'number' ? i : i.playerState;
    if (typeof s === 'number' && s !== state) { state = s; if (s === 0) queueNext(); if (s === 1) hideNext(); }
  });

  box.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), own = media.querySelector('video'), inVideo = e.target.tagName === 'VIDEO';
    if (k === 'arrowright' && !inVideo) { e.preventDefault(); step(1); }
    else if (k === 'arrowleft' && !inVideo) { e.preventDefault(); step(-1); }
    else if (k === 'k') { if (own) own.paused ? own.play() : own.pause(); else say(state === 1 ? 'pauseVideo' : 'playVideo'); }
    else if (k === 'j' || k === 'l') {
      const d = k === 'j' ? -5 : 5;
      if (own) own.currentTime = clamp(own.currentTime + d, 0, own.duration || 1e9);
      else { time = Math.max(0, time + d); say('seekTo', [time, true]); }
    }
  });
}
