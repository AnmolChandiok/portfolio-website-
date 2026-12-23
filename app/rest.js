/* Services, websites and about: short sections built from the data the admin page publishes. */
import { $, esc } from './util.js';
import { D, strip } from './data.js';
import { journey } from './journey.js';

export function rest({ play }) {
  /* each service is a track, and the work done under it sits on the track as clips */
  $('tracks').innerHTML = D.services.map(s => {
    const films = D.videos.filter(v => v.category === s.name).slice(0, 9);
    const lane = s.pack ? `<span class="frame" style="--ar:3.5"><span class="strip" style="--n:1;--ar:3.5"><img src="/packaging/ortho-track/label-flat-800.webp" alt="" loading="lazy"></span></span><span class="frame" style="--ar:1;background:#fff"><span class="strip" style="--n:1;--ar:1"><img src="/packaging/ortho-track/lid-flat-300.webp" alt="" loading="lazy"></span></span>`
      : films.length ? films.map(v => `<span class="frame" style="--ar:${v.ar.toFixed(4)}">${strip(v)}</span>`).join('') : '<em>Tell me which click you repeat most.</em>';
    const to = s.pack ? '#packaging' : films.length ? '#work' : '#contact', call = s.pack ? 'Turn it in 3D' : films.length ? `Watch ${s.count} ${s.count === 1 ? 'film' : 'films'}` : 'Ask about it';
    return `<a class="track" href="${to}"${films.length ? ` data-filter="${esc(s.name)}"` : ''} style="--c:var(--${s.label})"><span class="track-head"><b>${esc(s.name)}</b><i>${call}</i></span><span class="track-desc">${esc(s.desc)}</span><span class="track-lane" aria-hidden="true">${lane}</span></a>`;
  }).join('');
  $('services').dataset.colors = D.services.map(s => s.label).join(',') || 'sand';

  /* client websites, only when there are published ones */
  if (D.sites.length) {
    const src = (slug, p) => !p ? '' : /^(https?:)?\/\//.test(p) || p[0] === '/' ? p : `/websites/${slug}/${p}`;
    $('site-list').innerHTML = D.sites.map(s => `<a class="site-card" href="/website?p=${encodeURIComponent(s.slug)}">${s.cover ? `<img src="${esc(src(s.slug, s.cover))}" alt="" loading="lazy" width="1600" height="1000">` : ''}<div><h3>${esc(s.name)}</h3>${s.tagline ? `<p>${esc(s.tagline)}</p>` : ''}<span>${esc([s.client, s.year].filter(Boolean).join(', '))}</span></div></a>`).join('');
    $('site-list').classList.toggle('one', D.sites.length === 1); $('websites').hidden = false;
  }

  if (D.profile && D.profile.image) { const p = $('portrait'); if (!p.src.endsWith(D.profile.image)) p.src = '/' + D.profile.image.replace(/^\//, ''); }
  if (D.clients.length) $('fact-clients').textContent = D.clients.join(', ');
  const links = [[D.resume.file && '/' + D.resume.file.replace(/^\//, ''), 'Read my resume'], [D.social.behance, 'Behance'], [D.social.youtube, 'YouTube'], [D.social.linkedin, 'LinkedIn']].filter(l => l[0]);
  $('about-act').innerHTML = links.map(([u, t], i) => `<a class="btn${i ? ' quiet' : ''}" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`).join('');

  journey({ play });
}
