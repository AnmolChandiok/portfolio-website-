/* Your turn: cut on the beat.
   At rest there is only a word, cut in two. Start the music and a monitor takes its place: four bars, one kick per beat,
   and every press is a cut to a new shot. Then the visitor's own edit plays back in time.
   The music is synthesised and scheduled on the audio clock, so the beat grid it is judged against is exact. */
import { $, esc, clamp, calm, near, store, typing, emit } from './util.js';
import { D, strip, sharpen, featured } from './data.js';
import { audio, noise } from './sound.js';
import { Word } from './type.js';
import { session, glide } from './timeline.js';

const BEATS = 16, TEMPOS = [104, 118, 132], WINDOW = .105;   // seconds either side of a beat that still count

/* ---------------------------------------------------------------- the music */
export function score(ctx, out, t0, bpm, beats = BEATS) {
  const bus = ctx.createGain(); bus.gain.value = .8; bus.connect(out); const b = 60 / bpm, stop = [];
  const env = (t, a, v, d) => { const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(bus); return g; };
  const osc = (type, f, t, len, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(to); o.start(t); o.stop(t + len); stop.push(o); return o; };
  const hiss = (t, len, type, f, q, v, a = .001) => { const n = noise(ctx), k = ctx.createBiquadFilter(); k.type = type; k.frequency.value = f; k.Q.value = q; n.connect(k).connect(env(t, a, v, len)); n.start(t); n.stop(t + a + len + .02); stop.push(n); return k; };
  const kick = (t, v = .95) => { const o = osc('sine', 165, t, .42, env(t, .002, v, .34)); o.frequency.exponentialRampToValueAtTime(47, t + .11); hiss(t, .012, 'highpass', 2500, .7, .22); };
  const clap = t => { [0, .012, .026].forEach(d => hiss(t + d, .035, 'bandpass', 1650, 1.1, .3)); hiss(t + .03, .16, 'bandpass', 1500, .8, .2); };
  const hat = (t, open) => hiss(t, open ? .17 : .035, 'highpass', 8200, .6, open ? .075 : .06);
  const bass = (t, f, len) => { const k = ctx.createBiquadFilter(); k.type = 'lowpass'; k.Q.value = 5; k.frequency.setValueAtTime(620, t); k.frequency.exponentialRampToValueAtTime(170, t + len); k.connect(env(t, .006, .4, len)); osc('sawtooth', f, t, len + .05, k); osc('square', f / 2, t, len + .05, k); };
  const stab = (t, notes, len = .16, v = .085) => { const k = ctx.createBiquadFilter(); k.type = 'lowpass'; k.Q.value = 2; k.frequency.setValueAtTime(3400, t); k.frequency.exponentialRampToValueAtTime(700, t + len); k.connect(env(t, .004, v, len)); notes.forEach(n => { osc('sawtooth', n * 1.003, t, len + .05, k); osc('sawtooth', n * .997, t, len + .05, k); }); };
  const bars = [[55, [220, 261.6, 329.6]], [43.65, [220, 261.6, 349.2]], [65.4, [196, 261.6, 329.6]], [49, [196, 246.9, 293.7]]];
  for (let i = 0; i < beats; i++) {
    const t = t0 + i * b, [root, chord] = bars[Math.floor(i / 4) % 4], q = i % 4;
    kick(t); if (q % 2) clap(t); hat(t + b / 2, true); hat(t + b / 4); hat(t + b * .75);
    bass(t + b / 2, root, b * .4); if (q === 3) bass(t + b * .75, root * 1.5, b * .2);
    if (q === 0) stab(t + b * .75, chord); if (q === 1) stab(t + b * .5, chord); if (q === 3) stab(t + b * .25, chord, .3);
  }
  { const n = noise(ctx), k = ctx.createBiquadFilter(), g = ctx.createGain(), t = t0 + (beats - 4) * b; k.type = 'bandpass'; k.Q.value = 1.6; k.frequency.setValueAtTime(500, t); k.frequency.exponentialRampToValueAtTime(7000, t + 4 * b); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.11, t + 4 * b); n.connect(k).connect(g).connect(bus); n.start(t); n.stop(t + 4 * b); stop.push(n); }
  const end = t0 + beats * b; kick(end, 1); hiss(end, 1.1, 'highpass', 5200, .4, .16); stab(end, [110, 220, 261.6, 329.6], .9, .1);
  return { kill() { const t = ctx.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(0, t, .03); setTimeout(() => stop.forEach(s => { try { s.stop(); } catch (e) {} }), 160); } };
}
function countIn(ctx, out, t, bpm) { const b = 60 / bpm; for (let i = 0; i < 4; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), k = t + i * b; o.type = 'triangle'; o.frequency.value = i ? 880 : 1320; g.gain.setValueAtTime(.0001, k); g.gain.exponentialRampToValueAtTime(.32, k + .002); g.gain.exponentialRampToValueAtTime(.0001, k + .07); o.connect(g).connect(out); o.start(k); o.stop(k + .09); } }

/* ---------------------------------------------------------------- the game */
const LINES = [
  [16, 'Frame perfect. Are you looking for a job?'], [13, 'That is a clean edit. I would trust you with a reel.'],
  [9, 'Good instinct, a few frames late.'], [5, 'The beat got away from you here and there. That part is what I do all day.'], [0, 'The beat won this one. Have another go, it gets easier.']
];

export default function cut({ play }) {
  const el = $('cut'), btn = $('cut-btn'), mon = $('cut-mon'), shotEl = $('cut-shot'), lane = $('cut-beats'), count = $('cut-count'), scoreEl = $('cut-score'), reel = $('cut-reel');

  /* the title is cut in two; the halves close up as the section scrolls into place */
  const A = new Word(el.querySelector('.half-a'), 'Cut'), B = new Word(el.querySelector('.half-b'), 'Cut'), word = el.querySelector('.cut-word');
  const part = () => { const b = word.getBoundingClientRect(), k = clamp((b.top + b.height * .5 - innerHeight * .34) / (innerHeight * .6)); word.style.setProperty('--off', calm() ? .6 : (.32 + k * 1.5).toFixed(3)); };
  part(); addEventListener('scroll', part, { passive: true });
  word.addEventListener('pointermove', e => { const b = word.getBoundingClientRect(); word.style.setProperty('--at', clamp((e.clientY - b.top) / b.height * 100, 24, 76).toFixed(1) + '%'); });

  /* shots: real frames from every film, never two from the same one in a row, with a title card now and then */
  const pool = []; for (let f = 0; f < 4; f++) featured().forEach((v, i) => { if (f < v.n) pool.push({ v, f: (f + i) % v.n }); });
  const shots = [], cards = D.lines.length ? D.lines : ['Cut with purpose.'], tints = ['mango', 'rose', 'violet', 'sky', 'mint'];
  for (let i = 0, p = 0, c = 0; i < 30; i++) shots.push(i % 5 === 2 || !pool.length ? { card: cards[c % cards.length], tint: tints[c++ % tints.length] } : pool[p++ % pool.length]);
  let views = [], cur = -1, mode = 'idle'; const turn = m => { mode = m; el.classList.toggle('on', m !== 'idle'); };
  /* the pictures are fetched when the section comes on screen, not before */
  const fetchShots = () => {
    if (views.length) return; views = [...Array(shots.length)].map((_, i) => { const s = shots[i], d = document.createElement('div'); d.className = 'mon-shot'; d.style.visibility = 'hidden'; d.innerHTML = s.card ? `<div class="mon-card" style="--c:var(--${s.tint})"><span>${esc(s.card)}</span></div>` : `<span class="frame" style="--ar:${s.v.ar.toFixed(4)};--f:${s.f}">${strip(s.v, { eager: true })}</span>`; return shotEl.appendChild(d); });
    if (innerWidth > 860) setTimeout(() => sharpen(shotEl), 1200);
  };
  const show = i => { fetchShots(); const k = ((i % views.length) + views.length) % views.length; if (k === cur) return; if (cur >= 0) views[cur].style.visibility = 'hidden'; views[cur = k].style.visibility = 'visible'; views.forEach((v, j) => v.classList.toggle('live', j === k && !calm())); };

  let level = 0, bpm = TEMPOS[0], t0 = 0, cuts = [], hits = [], last = -9, music = null, raf = 0, ctx = null, n = 0, wait = 0;
  const beat = () => 60 / bpm, total = () => BEATS * beat(), x = t => clamp(t / total()) * 100;
  const ruler = () => Array.from({ length: BEATS }, (_, i) => `<i class="${i % 4 ? '' : 'bar1'}" style="left:${(i / BEATS * 100).toFixed(3)}%"></i>`).join('');
  lane.innerHTML = ruler(); let head = null;
  const heard = () => ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - t0;   // what the ear is hearing right now

  function start() {
    if (mode !== 'idle' && mode !== 'done') return;
    ({ ctx } = audio()); const { out } = audio(); if (music) music.kill();
    turn('count'); el.classList.remove('scored'); emit('hush', true); cuts = []; hits = new Array(BEATS).fill(null); n = 0; last = -9; bpm = TEMPOS[level]; scoreEl.innerHTML = ''; reel.hidden = true;
    lane.innerHTML = ruler() + '<s></s>'; head = lane.lastChild; frameUp(); btn.textContent = 'Get ready'; btn.classList.add('live');
    const now = ctx.currentTime + .15; t0 = now + 4 * beat(); countIn(ctx, out, now, bpm); music = score(ctx, out, t0, bpm); show(0); run();
  }
  /* the monitor and the button belong on one screen */
  function frameUp() { const r = el.getBoundingClientRect(), over = Math.max(0, r.height - innerHeight); if (Math.abs(r.top + over) > 6) glide(r.top + over + scrollY, 600); }
  function press(e) {
    // judge the moment the key went down, not the moment the browser got round to telling us
    const lag = e && e.timeStamp ? clamp((performance.now() - e.timeStamp) / 1000, 0, .3) : 0;
    if (mode !== 'cut') return; const t = heard() - lag; if (t - last < .13 || t < -.2 || t > total() + .12) return; last = t;
    btn.classList.add('hit'); clearTimeout(btn._t); btn._t = setTimeout(() => btn.classList.remove('hit'), 90);
    show(++n); const k = Math.round(t / beat()), off = t - k * beat(), good = k >= 0 && k < BEATS && Math.abs(off) <= WINDOW && !hits[k];
    if (good) hits[k] = { off }; cuts.push({ t: Math.max(0, t), shot: n, good });
    const u = document.createElement('u'); u.style.left = x(Math.max(0, t)) + '%'; if (good) u.className = 'good'; lane.appendChild(u);
  }
  function run() {
    cancelAnimationFrame(raf); const loop = () => {
      const t = heard();
      if (mode === 'count') {
        const left = Math.ceil(-t / beat()); count.textContent = left > 0 && left < 5 ? left : '';
        if (t >= -.18) { turn('cut'); btn.textContent = 'CUT'; count.textContent = ''; }
      } else if (mode === 'cut') {
        head.style.left = x(t) + '%'; if (t > total() + .75) return finish();
      } else if (mode === 'replay') {
        head.style.left = x(t) + '%'; let k = 0; for (const c of cuts) if (t >= c.t) k = c.shot; show(k);
        if (t > total() + 1.2) { turn('done'); btn.disabled = false; label(); emit('hush', false); return; }
      }
      raf = requestAnimationFrame(loop);
    }; raf = requestAnimationFrame(loop);
  }
  const label = () => { btn.classList.remove('live', 'hit'); btn.textContent = mode === 'done' ? (level ? 'Go again, faster' : 'Cut it again') : 'Start the music'; wait = performance.now() + 500; };

  function finish() {
    const good = hits.filter(Boolean), g = good.length, avg = g ? Math.round(good.reduce((a, h) => a + h.off, 0) / g * 1000) : 0, best = Math.max(store.get('cut', 0), g); store.set('cut', best);
    el.classList.toggle('scored', !!cuts.length);   // the result takes the place of the instructions
    if (!cuts.length) { turn('idle'); label(); emit('hush', false); scoreEl.innerHTML = '<p>No cuts at all. A bold director\'s choice. Press the button on every kick to change the shot.</p>'; return; }
    session.beat = { hits: g, of: BEATS, bpm }; const line = LINES.find(l => g >= l[0])[1];
    const timing = g > 2 ? (Math.abs(avg) < 12 ? ' Dead centre on average.' : ` On average ${Math.abs(avg)} milliseconds ${avg < 0 ? 'early' : 'late'}.`) : '';
    level = g >= 12 ? Math.min(level + 1, TEMPOS.length - 1) : g < 6 ? Math.max(0, level - 1) : level;
    scoreEl.innerHTML = `<strong>${g} of ${BEATS} on the beat</strong><p>${line}${timing}${best > g ? ` Your best is ${best}.` : ''}</p>`; reel.hidden = !D.videos.length;
    /* their edit, laid out as clips and played back in time */
    lane.innerHTML = ruler() + [{ t: 0, shot: 0 }, ...cuts].map((c, i, a) => { const e = i + 1 < a.length ? a[i + 1].t : total(), s = shots[c.shot % shots.length], w = x(e) - x(c.t); return w < .6 ? '' : `<b style="left:${x(c.t).toFixed(2)}%;width:calc(${w.toFixed(2)}% - 2px);${s.card ? `background:var(--${s.tint})` : ''}">${s.card ? '' : `<span class="frame" style="height:100%;--f:${s.f}">${strip(s.v, { eager: true })}</span>`}</b>`; }).join('') + '<s></s>'; head = lane.lastChild;
    const { ctx: c2, out } = audio(); btn.textContent = 'This is your edit'; btn.classList.remove('live', 'hit'); btn.disabled = true; turn('replay'); t0 = c2.currentTime + .35; music.kill(); music = score(c2, out, t0, bpm); show(0); run();
  }

  reel.addEventListener('click', () => { const reels = D.videos.filter(v => v.ar < 1 && /reel|short/i.test(v.category)), list = reels.length ? reels : D.videos; if (music) music.kill(); cancelAnimationFrame(raf); turn('done'); btn.disabled = false; label(); emit('hush', false); play(list[0], null, list); });
  btn.addEventListener('pointerdown', e => { if (mode === 'cut') { e.preventDefault(); press(e); } });
  btn.addEventListener('click', e => { if ((mode === 'idle' || mode === 'done') && performance.now() > wait) start(); else if (mode === 'cut' && !e.detail) press(); });
  mon.addEventListener('pointerdown', e => { if (mode === 'cut') press(e); }); mon.addEventListener('click', () => { if ((mode === 'idle' || mode === 'done') && performance.now() > wait) start(); });
  addEventListener('keydown', e => { if (e.code !== 'Space' || (mode !== 'cut' && mode !== 'count') || typing(e)) return; e.preventDefault(); if (!e.repeat) press(e); });
  /* leaving the section, or the tab, stops the music. Coming back, the section is as quiet as it was at first. */
  const stop = () => { if (mode === 'idle' || mode === 'done') return; cancelAnimationFrame(raf); if (music) music.kill(); turn('idle'); count.textContent = ''; btn.disabled = false; label(); emit('hush', false); lane.innerHTML = ruler(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  near(el, v => { if (v) { fetchShots(); return; } stop(); if (mode === 'done') { turn('idle'); el.classList.remove('scored'); scoreEl.innerHTML = ''; reel.hidden = true; label(); } });
}
