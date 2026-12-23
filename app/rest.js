/* Services, websites and about: quiet sections built from the data the admin page publishes. */
import { $, $$, esc, calm, clamp, ticker } from './util.js';
import { D, strip } from './data.js';
import { journey } from './journey.js';

export function rest({ play }) {
  /* one line per service. The number at the end is counted from the published films. */
  const row = s => {
    const films = D.videos.filter(v => v.category === s.name).length, to = s.pack ? '#packaging' : films ? '#work' : '#contact';
    return `<a href="${to}"${films && !s.pack ? ` data-filter="${esc(s.name)}"` : ''}><b>${esc(s.name)}</b><span>${esc(s.desc)}</span><i>${s.pack ? 'Turn it in 3D' : films ? `Watch ${films} ${films === 1 ? 'film' : 'films'}` : 'Ask about it'}</i></a>`;
  };
  $('tracks').innerHTML = D.services.map(row).join('');
  $('services').dataset.colors = D.services.map(s => s.label).join(',') || 'sand';
  if (matchMedia('(hover:hover) and (min-width:861px)').matches) peek();

  /* client websites, only when there are published ones */
  if (D.sites.length) {
    const src = (slug, p) => !p ? '' : /^(https?:)?\/\//.test(p) || p[0] === '/' ? p : `/websites/${slug}/${p}`;
    $('site-list').innerHTML = D.sites.map(s => `<a class="site" href="/website?p=${encodeURIComponent(s.slug)}">${s.cover ? `<img src="${esc(src(s.slug, s.cover))}" alt="" loading="lazy" width="1600" height="1000">` : ''}<div class="low"><div class="say"><h3>${esc(s.name)}</h3>${s.tagline ? `<p>${esc(s.tagline)}</p>` : ''}</div><span class="link">See the project</span></div></a>`).join('');
    $('websites').hidden = false;
  }

  if (D.profile && D.profile.image) { const p = $('portrait'); if (!p.src.endsWith(D.profile.image)) p.src = '/' + D.profile.image.replace(/^\//, ''); }
  if (D.clients.length) $('fact-clients').textContent = D.clients.join(', ');
  const links = [[D.resume.file && '/' + D.resume.file.replace(/^\//, ''), 'Read my resume'], [D.social.behance, 'Behance'], [D.social.youtube, 'YouTube'], [D.social.linkedin, 'LinkedIn']].filter(l => l[0]);
  $('about-act').innerHTML = links.map(([u, t]) => `<a class="link" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`).join('');

  journey({ play });
}

/* With a mouse: point at a service and one of its films trails the pointer, a new cut every second. */
function peek() {
  const box = document.createElement('div'), lines = $$('#tracks a'); box.className = 'peek frame'; box.setAttribute('aria-hidden', 'true'); document.body.appendChild(box);
  let list = [], k = 0, t = 0, x = 0, y = 0, tx = 0, ty = 0, on = false;
  const cut = () => { if (!list.length) return; const [v, f] = list[k++ % list.length]; box.style.setProperty('--ar', v.ar); if (box._v !== v) { box._v = v; box.innerHTML = v.html || strip(v, { eager: true }); } box.style.setProperty('--f', f); };
  const wake = ticker(() => { x += (tx - x) * (calm() ? 1 : .16); y += (ty - y) * (calm() ? 1 : .16); box.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; return Math.abs(tx - x) + Math.abs(ty - y) > .3; });
  const label = { ar: 3.504, n: 1, html: '<span class="strip" style="--n:1;--ar:3.504"><img src="/packaging/ortho-track/label-flat-800.webp" alt=""></span>' };
  const aim = e => { const w = 200 * (+getComputedStyle(box).getPropertyValue('--ar') || 1.6); tx = clamp(e.clientX + 26, 0, innerWidth - w - 24); ty = clamp(e.clientY - 216, 12, innerHeight - 260); };
  lines.forEach((a, i) => {
    const s = D.services[i], films = D.videos.filter(v => v.category === s.name);
    a.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse') return; clearInterval(t); list = s.pack ? [[label, 0]] : films.flatMap(v => [[v, 0], [v, Math.min(1, v.n - 1)]]); k = 0; box.classList.toggle('on', !!list.length); if (!list.length) return;
      cut(); aim(e); if (!on) { x = tx; y = ty; on = true; } wake(); if (!calm()) t = setInterval(cut, 900);
    });
    a.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { aim(e); wake(); } });
  });
  const off = () => { clearInterval(t); on = false; box.classList.remove('on'); }; $('tracks').addEventListener('pointerleave', off); addEventListener('scroll', off, { passive: true });
}
