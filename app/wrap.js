/* Packaging. The Ortho Track bucket stands in front of the word WRAP and can be turned.
   Type a brand name and the same bucket is relabelled live, lid included, and the whole section is re-lit to match.
   three.js is only downloaded once this section is close. */
import { $, $$, clamp, lerp, calm, near, Tween, ticker, toast, on, touchy } from './util.js';
import { D, HEX } from './data.js';
import { Word, drawWord } from './type.js';
import { session } from './timeline.js';
import { tick, ding } from './sound.js';

const COLORS = ['mint', 'mango', 'violet', 'sky', 'rose', 'white'], PAPER = { ...HEX, white: '#FFFFFF' };
/* the room colour each label colour looks best in */
const ROOM = { mint: 'mango', mango: 'violet', violet: 'mango', sky: 'rose', rose: 'mint', white: 'rose' };
const STYLES = ['Blocks', 'Bold', 'Stripes'];
const FRONT = .41;   // the part of the wrap that faces the camera when the bucket is at rest

/* a name reads best in short, wide rows, and a space is always the best place to break */
function rowsOf(name) {
  const halve = (w, n) => Array.from({ length: n }, (_, i) => w.slice(Math.ceil(w.length * i / n), Math.ceil(w.length * (i + 1) / n)));
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 1) return halve(words[0], words[0].length <= 4 ? 1 : words[0].length <= 8 ? 2 : 3);
  const rows = words.flatMap(w => w.length > 7 ? halve(w, 2) : [w]); while (rows.length > 3) { const k = rows.map((r, i) => i ? r.length + rows[i - 1].length : 99), i = k.indexOf(Math.min(...k)); rows.splice(i - 1, 2, rows[i - 1] + rows[i]); }
  return rows;
}

export function drawLabel(cv, name, color, style) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height, base = PAPER[color], ink = '#121214', all = Object.values(HEX).slice(0, 5), rows = rowsOf(name), pw = W / 2;
  c.fillStyle = style === 'Blocks' ? '#fff' : base; c.fillRect(0, 0, W, H);
  if (style === 'Stripes') { c.save(); c.fillStyle = ink; const s = H * .16; for (let x = -H; x < W + H; x += s * 2) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + s, H); c.lineTo(x + s + H * .5, 0); c.lineTo(x + H * .5, 0); c.fill(); } c.restore(); }
  [FRONT, FRONT + .5, FRONT - .5].forEach(center => {
    const x0 = center * W - pw / 2, bw = pw * .6, bx = x0 + (pw - bw) / 2, top = H * .13, bh = H * .62, g = H * .022, rh = (bh - g * (rows.length - 1)) / rows.length;
    if (style === 'Stripes') { c.fillStyle = base; c.fillRect(bx - H * .06, top - H * .06, bw + H * .12, bh + H * .12); }
    rows.forEach((r, i) => drawWord(c, r, bx, top + i * (rh + g), bw, rh, style === 'Blocks'
      ? { gap: H * .014, blocks: [...r].map((_, k) => { const at = all.indexOf(base); return all[((at < 0 ? 0 : at) + k + i * 2) % 5]; }), radius: H * .02, inset: H * .03, fill: ink }
      : { gap: H * .03, fill: ink }));
    c.fillStyle = style === 'Stripes' ? base : 'transparent'; if (style === 'Stripes') c.fillRect(bx - H * .06, H * .845, bw + H * .12, H * .085);
    c.fillStyle = ink; c.font = `600 ${H * .043}px "Libre Franklin", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A quick test on anmol.dpdns.org', x0 + pw / 2, H * .888);
  });
}
function drawLid(cv, name, color, style) {
  const c = cv.getContext('2d'), S = cv.width, first = name.trim()[0] || 'A'; c.fillStyle = style === 'Blocks' ? HEX[COLORS.includes(color) && color !== 'white' ? color : 'mint'] : PAPER[color]; c.fillRect(0, 0, S, S);
  drawWord(c, first, S * .27, S * .25, S * .46, S * .5, { fill: '#121214' });
  c.strokeStyle = '#121214'; c.lineWidth = S * .018; c.beginPath(); c.arc(S / 2, S / 2, S * .445, 0, 7); c.stroke();
}

export default async function wrap() {
  const sec = $('packaging'), stage = $('stage'), cv = $('stage-3d'), word = new Word($('wrap-word'), 'Wrap');
  const state = { brand: '', color: 'mint', style: 'Blocks' };

  /* ---- controls ---- */
  $('lab-colors').innerHTML = COLORS.map(k => `<button type="button" data-k="${k}" style="--c:${PAPER[k]}${k === 'white' ? ';box-shadow:inset 0 0 0 2px #C9C9CE' : ''}" aria-label="${k}" aria-pressed="${k === state.color}"></button>`).join('');
  $('lab-styles').innerHTML = STYLES.map(k => `<button type="button" data-k="${k}" aria-pressed="${k === state.style}">${k}</button>`).join('');

  /* the word rides round an invisible bucket: the letter facing you is widest */
  const lean = a => { word.weight = [...word.word].map((_, i, w) => .68 + .6 * (.5 + .5 * Math.cos((i + .5) / w.length * 5.2 - 2.6 + a))); word.draw(); }; lean(0);

  let T, renderer, scene, camera, bucket, label, lidTop, ortho = {}, own = null, ready = false;
  try {
    T = await import('three'); const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, touchy ? 1.75 : 2)); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .02).texture;
    camera = new T.PerspectiveCamera(26, 1, .1, 200);
    const light = (i, x, y, z) => { const l = new T.DirectionalLight(0xffffff, i); l.position.set(x, y, z); scene.add(l); return l; };
    const key = light(1.7, 5, 26, 12); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -13, right: 13, top: 16, bottom: -8, near: 1, far: 70 }); key.shadow.radius = 9;
    light(.8, -14, 8, 10); light(.7, 0, 10, -16); scene.add(new T.HemisphereLight(0xffffff, 0xbdbdbd, .7));

    /* same proportions as the full-screen Ortho Track model */
    const V = (x, y) => new T.Vector2(x, y), arc = (cx, cy, r, a, b, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return V(cx + r * Math.cos(t), cy + r * Math.sin(t)); });
    const R0 = 4.38, R1 = 5.35, rAt = y => R0 + (R1 - R0) * (y - .18) / 8.72;
    const plastic = new T.MeshPhysicalMaterial({ color: 0xf7f7f6, roughness: .2, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.3, side: T.DoubleSide });
    const lathe = (pts, seg = 150) => { const m = new T.Mesh(new T.LatheGeometry(pts, seg), plastic); m.castShadow = m.receiveShadow = true; return m; };
    bucket = new T.Group(); scene.add(bucket);
    bucket.add(lathe([V(.001, 0), V(4.16, 0), ...arc(4.16, .2, .2, -90, 0, 6).slice(1), V(R0, .23), V(R1, 8.9), V(5.42, 8.92), ...arc(5.59, 9.07, .12, -90, 0, 5), ...arc(5.59, 9.83, .12, 0, 90, 5), V(5.45, 9.97), V(5.2, 9.97), V(rAt(8.9) - .18, 8.9), V(rAt(1) - .18, 1), V(.001, 1)]));
    label = new T.Mesh(new T.CylinderGeometry(rAt(8.75) + .012, rAt(.4) + .012, 8.35, 200, 1, true), new T.MeshPhysicalMaterial({ roughness: .34, clearcoat: .6, clearcoatRoughness: .15, envMapIntensity: 1.1 })); label.position.y = 4.575; label.rotation.y = Math.PI + .565; label.castShadow = true; bucket.add(label);
    bucket.add(lathe([V(5.45, 10), V(5.73, 10), ...arc(5.73, 10.12, .12, -90, 0, 5), ...arc(5.73, 10.73, .12, 0, 90, 5), V(5.62, 10.86), V(5.54, 10.96), ...arc(5.28, 11.25, .34, -48, 180, 18), V(4.94, 11.15)]));
    lidTop = new T.Mesh(new T.CircleGeometry(4.945, 110), new T.MeshPhysicalMaterial({ roughness: .45, clearcoat: .3, clearcoatRoughness: .35, color: 0xd6d6d6 })); lidTop.rotation.x = -Math.PI / 2; lidTop.position.y = 11.151; bucket.add(lidTop);
    const floor = new T.Mesh(new T.PlaneGeometry(90, 90), new T.ShadowMaterial({ opacity: .2 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const s = document.createElement('canvas'); s.width = s.height = 256; const g = s.getContext('2d'), gr = g.createRadialGradient(128, 128, 60, 128, 128, 128); gr.addColorStop(0, 'rgba(18,18,20,.55)'); gr.addColorStop(.6, 'rgba(18,18,20,.16)'); gr.addColorStop(1, 'rgba(18,18,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const blob = new T.Mesh(new T.PlaneGeometry(13.4, 13.4), new T.MeshBasicMaterial({ map: new T.CanvasTexture(s), transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = .01; scene.add(blob);

    const an = renderer.capabilities.getMaxAnisotropy(), dress = t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = an; return t; }, load = u => new Promise((ok, no) => new T.TextureLoader().load(u, t => ok(dress(t)), undefined, no));
    [ortho.label, ortho.lid] = await Promise.all([load('/packaging/ortho-track/label.webp'), load('/packaging/ortho-track/lid.jpg')]);
    label.material.map = ortho.label; lidTop.material.map = ortho.lid; label.material.needsUpdate = lidTop.material.needsUpdate = true;
    const big = touchy || renderer.capabilities.maxTextureSize < 4096 ? 2048 : 4096, a = document.createElement('canvas'); a.width = big; a.height = Math.round(big / 3.507); const b = document.createElement('canvas'); b.width = b.height = big / 4;
    own = { a, b, label: dress(new T.CanvasTexture(a)), lid: dress(new T.CanvasTexture(b)) }; ready = true;
  } catch (e) { $('lab').hidden = true; cv.hidden = true; return; }   // no WebGL: the still picture stays

  /* ---- camera, drag, idle spin ---- */
  let isOwn = false, yaw = -.35, vy = 0, pitch = .2, drag = null, seen = false, moving = !calm(), hushed = false, t0 = 0, quality = 2, pace = 16, frames = 0; const whip = new Tween(0, 950);
  function frame(w, h, cx = .5) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.setViewOffset(w, h, w * (.5 - cx), 0, w, h); camera.updateProjectionMatrix(); }
  const size = () => frame(stage.clientWidth, stage.clientHeight, parseFloat(getComputedStyle(sec).getPropertyValue('--cx')) / 100 || .5);
  const aim = aspect => { const d = 36 / Math.min(1, aspect / .74), y = 6.15; camera.position.set(0, y + d * Math.sin(pitch), d * Math.cos(pitch)); camera.lookAt(0, y, 0); };

  /* draws only while something is changing and the stage is really on screen, and steps itself down on slow machines */
  const wake = ticker(now => {
    const gone = now - t0, dt = Math.min(.05, gone / 1000), idle = moving && !hushed && quality > 0, whipping = whip.step(now); t0 = now;
    if (!drag) { yaw += vy; vy *= .94; pitch = lerp(pitch, .2, .02); if (idle && Math.abs(vy) < .003) { if (isOwn) yaw = lerp(yaw, Math.sin(now / 1500) * .42, .03); else yaw += dt * .34; } }
    bucket.rotation.y = yaw + whip.v; aim(camera.aspect); lean(yaw + whip.v); renderer.render(scene, camera);
    if (gone < 600 && ++frames > 3) {
      pace = lerp(pace, gone, .12);
      if (frames > 22 && quality === 2 && pace > 30) { quality = 1; pace = 16; frames = 0; renderer.setPixelRatio(1); size(); }
      else if (frames > 22 && quality === 1 && pace > 48) quality = 0;
    }
    return seen && (!!drag || Math.abs(vy) > .0005 || Math.abs(pitch - .2) > .004 || whipping || idle);
  });
  new ResizeObserver(() => { size(); wake(); }).observe(stage); size();
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); wake(); });
  cv.addEventListener('pointermove', e => { if (!drag) return; vy = (e.clientX - drag.x) * .0085; yaw += vy; pitch = clamp(pitch + (e.clientY - drag.y) * .003, .04, .85); drag = { x: e.clientX, y: e.clientY }; });
  ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { drag = null; }));
  on('motion', v => { moving = v && !calm(); wake(); }); on('hush', v => { hushed = v; if (!v) wake(); });
  near(stage, v => { seen = v; frames = 0; if (!v) return; wake(); if (!stage.classList.contains('live')) requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('live'))); }, '-14% 0px');

  /* ---- relabelling: hidden inside a fast spin, the way an editor hides a cut in a whip pan ---- */
  let swapT = 0;
  const wear = mine => { label.material.map = mine ? own.label : ortho.label; lidTop.material.map = mine ? own.lid : ortho.lid; wake(); };
  const print = () => { drawLabel(own.a, state.brand, state.color, state.style); drawLid(own.b, state.brand, state.color, state.style); own.label.needsUpdate = own.lid.needsUpdate = true; };
  const wa = () => { const t = state.brand ? `Hi Anmol, I put "${state.brand}" on a bucket on your website. Can you design the real packaging?` : 'Hi Anmol, I need packaging designed.'; const n = D.phone.replace(/\D/g, ''); $('lab-ask').href = n ? `https://wa.me/${n}?text=${encodeURIComponent(t)}` : `mailto:${D.email}?subject=Packaging&body=${encodeURIComponent(t)}`; $('lab-ask').target = '_blank'; $('lab-ask').rel = 'noopener'; }; wa();
  function update() {
    const mine = !!state.brand; session.brand = state.brand; wa(); $('lab-reset').hidden = !mine; if (mine) print(); wake();
    sec.style.setProperty('--c', `var(--${mine ? ROOM[state.color] : 'rose'})`);
    if (mine === isOwn) return; isOwn = mine; clearTimeout(swapT); vy = 0; const now = (yaw + whip.v) % (Math.PI * 2);
    if (calm()) { wear(mine); yaw = 0; whip.set(0); return; }
    yaw = 0; whip.set(now - Math.PI * 4); whip.to(0, 1100); swapT = setTimeout(() => wear(mine), 170); wake(); tick();   // two fast turns that end facing front
  }
  const input = $('lab-brand'); input.addEventListener('input', () => { state.brand = input.value.replace(/\s+/g, ' ').trimStart().slice(0, 14).trimEnd(); update(); });
  $('lab').addEventListener('submit', e => { e.preventDefault(); input.blur(); });
  const choose = (box, key) => $(box).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state[key] = b.dataset.k; $$('button', $(box)).forEach(x => x.setAttribute('aria-pressed', x === b)); if (!state.brand) { state.brand = 'Your brand'; input.placeholder = 'Your brand'; } update(); });
  choose('lab-colors', 'color'); choose('lab-styles', 'style');
  $('lab-reset').addEventListener('click', () => { input.value = ''; input.placeholder = 'Type a name'; state.brand = ''; update(); });

  /* ---- a picture to keep ---- */
  function snapshot(w, h, turn = 0) {
    const old = [renderer.getPixelRatio(), bucket.rotation.y, pitch]; renderer.setPixelRatio(1); frame(w, h); bucket.rotation.y = turn; pitch = .2; aim(w / h); renderer.render(scene, camera);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cv, 0, 0); renderer.setPixelRatio(old[0]); bucket.rotation.y = old[1]; pitch = old[2]; size(); wake(); return c;
  }
  session.view = () => { renderer.render(scene, camera); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; };   // what the razor cuts
  session.bucket = () => state.brand && ready ? snapshot(900, 900, 0) : null;
  $('lab-save').addEventListener('click', async () => {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), name = state.brand || 'Ortho Track';
    x.fillStyle = HEX[state.brand ? ROOM[state.color] : 'rose']; x.fillRect(0, 0, W, H);
    const rows = rowsOf(name), g = 14, rh = (760 - g * (rows.length - 1)) / rows.length; rows.forEach((r, i) => drawWord(x, r, 48, 48 + i * (rh + g), W - 96, rh, { gap: 16 }));
    x.drawImage(snapshot(1080, 1080, 0), 0, 250); x.fillStyle = '#121214'; x.font = '600 30px "Libre Franklin", sans-serif'; x.fillText('Put your brand on a bucket: anmol.dpdns.org', 48, H - 44);
    await saveImage(c, `${name.replace(/[^\w]+/g, '-').toLowerCase()}-bucket.png`); ding();
  });
  update();
}

/* saves a canvas; phones get the share sheet, which is where "save to photos" lives */
export async function saveImage(canvas, file, text) {
  // made in one go, not awaited: iPhones only open the share sheet straight from a tap
  const raw = atob(canvas.toDataURL('image/png').split(',')[1]), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'image/png' }), f = new File([blob], file, { type: 'image/png' });
  if (touchy && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], ...(text ? { text } : {}) }); } catch (e) {} return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Saved to your downloads');
}
