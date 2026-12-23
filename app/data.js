/* Everything the admin page publishes, loaded and tidied in one place.
   Text: data/content.json. Videos: data/videos.json. Client websites: data/websites.json. */
import { $, $$, esc } from './util.js';

/* Real frames from each film, side by side in one image: media/frames/<id>-s.webp and -l.webp.
   The number is how many frames the strip holds. Videos added later from the admin page have no strip yet
   and use YouTube's own stills instead, so nothing needs to be done for them. */
const FRAMES = {
  'HFCOP3gnXBU': 4, 'RkdxejBvoPY': 3, '-kv-pQQVBXg': 2, 'D7DKrBgwamE': 4, 'tGgPQV6jet8': 3, 'rS8y_pvfJsA': 3, 'cUUus-9DAx4': 2, 'Rw6tX3h8tYU': 3,
  'zyQAIvDuaZs': 3, '0uaKJ1pl184': 3, '8QQtYfzaB7o': 3, 'MxeZFr-wmUk': 3, 'l-5I9RVT80M': 3, '5YaRsU4jO7k': 3, 'H1ScSGMbUx0': 3
};

/* One label colour per kind of work, in the order the services are listed, like clip labels in an editing timeline. */
export const LABELS = ['violet', 'mango', 'mint', 'sky', 'rose', 'sand'];
export const HEX = { violet: '#9B87F5', mango: '#FFC23C', mint: '#27D3A2', sky: '#39B8F2', rose: '#FF86B8', sand: '#CDBFA6' };

export const D = { content: {}, videos: [], services: [], cats: [], clients: [], lines: [], journey: [], sites: [], social: {}, resume: {}, email: '', phone: '', instagram: '' };

const clean = s => String(s || '').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
const at = (o, path) => path.split('.').reduce((a, k) => (a && a[k] != null ? a[k] : undefined), o);
const ratio = a => { const m = String(a || '').match(/(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)/); return m ? +m[1] / +m[2] : 16 / 9; };
export const shape = r => r < .8 ? '9:16' : r > 1.25 ? '16:9' : r === 1 ? '1:1' : '4:5';

/* YouTube titles are written for YouTube search. For labels on the site, pull them apart:
   "Covered Home Store on behalf of Square Foot Story (Shot & Edit)" -> Home Store / Square Foot Story / Shot & Edit */
function parts(raw) {
  const title = clean(raw); let t = title, did = '', client = '';
  const lead = String(raw || '').trim().split(/\s{2,}/);   // "SKA Group  Can early delivery...": a lost separator
  if (lead.length > 1 && !title.includes('|') && title.length > 40 && lead[0].length > 3) return { short: clean(lead[0]), client, did };
  const role = t.match(/\(([^()]{3,60})\)\s*$/); if (role) { did = role[1]; t = t.slice(0, role.index).trim(); }
  t = t.split(' | ')[0].trim();
  const behalf = t.match(/^(?:covered\s+)?(.+?)\s+on behalf of\s+(.+)$/i); if (behalf) { t = behalf[1]; client = behalf[2]; }
  const made = t.match(/^(.{6,}?)\s+for\s+(@?\S.*)$/i); if (made && !client) { t = made[1]; client = made[2]; }
  const q = t.indexOf('?'); if (q > 12 && q < t.length - 1) t = t.slice(0, q + 1);
  return { short: t || title, client: client.replace(/^Squares Foot/, 'Square Foot'), did };
}

const getJSON = async (path, fallback) => {
  try { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw 0; return await r.json(); } catch (e) { return fallback; }
};
const inline = id => { try { return JSON.parse($(id).textContent); } catch (e) { return null; } };

export async function load() {
  const fb = inline('fallback') || {};
  const [content, vids, social, profile, resume, sites] = await Promise.all([
    getJSON('data/content.json', fb.content || {}), getJSON('data/videos.json', fb.videos || {}), getJSON('data/social.json', fb.social || {}),
    getJSON('data/profile.json', fb.profile || {}), getJSON('data/resume.json', fb.resume || {}), getJSON('data/websites.json', null)
  ]);
  D.content = content; D.social = social || {}; D.resume = resume || {}; D.profile = profile || {};
  D.journey = inline('journey-data') || [];
  D.sites = ((sites && sites.sites) || []).filter(s => s.published);

  D.services = [1, 2, 3, 4, 5, 6].map((n, i) => ({ name: clean(at(content, `services.item${n}Name`)), desc: clean(at(content, `services.item${n}Desc`)), label: LABELS[i] })).filter(s => s.name);
  D.services.forEach(s => { s.pack = /packag/i.test(s.name); });

  D.videos = (Array.isArray(vids) ? vids : (vids && vids.videos) || []).filter(v => v && !v.hidden && (v.id || v.src || v.externalUrl));
  D.videos.forEach((v, i) => {
    const p = parts(v.title), named = clean(v.client);
    v.i = i; v.ar = ratio(v.aspect); v.title = clean(v.title) || 'Untitled'; v.category = clean(v.category) || 'Other';
    v.short = p.short; v.did = p.did; v.client = named && !/^anmol/i.test(named) ? named : p.client;
    v.youtube = !!v.id && v.type !== 'external' && v.type !== 'file';
    v.n = v.poster ? 1 : FRAMES[v.id] || (v.youtube ? 4 : 1); v.local = !v.poster && !!FRAMES[v.id];
  });
  D.services.forEach(s => { s.count = D.videos.filter(v => v.category === s.name).length; if (s.count) D.cats.push(s); });
  D.videos.forEach(v => { if (!D.cats.some(c => c.name === v.category)) D.cats.push({ name: v.category, desc: '', label: 'sand', count: D.videos.filter(x => x.category === v.category).length }); });
  D.videos.forEach(v => { v.label = D.cats.find(c => c.name === v.category).label; });

  D.clients = String(at(content, 'clients.list') || '').split(',').map(clean).filter(Boolean);
  D.lines = String(at(content, 'vision.lines') || '').split('\n').map(clean).filter(Boolean);
  D.email = clean(at(content, 'contact.email')); D.phone = clean(at(content, 'contact.phone'));
  D.instagram = clean(D.social.instagram) || 'https://instagram.com/pluseshot';

  $$('[data-c]').forEach(el => { const v = at(content, el.dataset.c); if (typeof v === 'string' && v.trim()) el.textContent = v.trim(); });
  return D;
}

export const featured = () => [...D.videos].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.i - b.i);

const yt = (id, n) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/${n}.jpg`;

/* The frames of a film as one wide strip. Set --f on any parent to choose the frame that shows. */
export function strip(v, { large = false, eager = false } = {}) {
  const load = eager ? '' : ' loading="lazy"', wrap = (inner, n) => `<span class="strip" style="--n:${n};--ar:${v.ar.toFixed(4)}">${inner}</span>`;
  if (v.poster) return wrap(`<img src="${esc(v.poster)}" alt=""${load}>`, 1);
  if (v.local) return wrap(`<img src="/media/frames/${v.id}-${large ? 'l' : 's'}.webp" data-l="/media/frames/${v.id}-l.webp" alt=""${load} decoding="async">`, v.n);
  if (v.youtube) {
    const names = v.ar < 1 ? ['oar2', 'oar1', 'oar3', 'hqdefault'] : ['hqdefault', 'hq1', 'hq2', 'hq3'];
    return wrap(names.map(n => `<img src="${yt(v.id, n)}" alt=""${load} onerror="this.onerror=null;this.src='${yt(v.id, 'hqdefault')}'">`).join(''), 4);
  }
  if (v.type === 'file' && v.src) return wrap(`<video src="${esc(v.src)}" muted playsinline preload="metadata"></video>`, 1);
  return wrap('', 1);
}

/* swap a strip to its sharp version once it is shown large */
export function sharpen(root) {
  $$('img[data-l]', root).forEach(img => {
    const src = img.dataset.l; delete img.dataset.l;
    const big = new Image(); big.onload = () => { img.src = src; }; big.src = src;
  });
}
