// Starts the built site on a Node host (Hostinger). Same shape as the Kesar Securities app.
// No top-level await: some hosts load the entry file with require(), which cannot wait for it.
import { existsSync } from 'node:fs';
import http from 'node:http';

process.env.ASTRO_NODE_AUTOSTART = 'disabled';
// site/ is the ready-made copy inside deploy/kedar-site.zip, dist/ is a local build
const entry = ['./site/server/entry.mjs', './dist/server/entry.mjs'].map((p) => new URL(p, import.meta.url)).find((u) => existsSync(u));
const site = entry ? import(entry.href) : Promise.reject(new Error('no built site found next to server.js'));
site.catch((e) => console.error('SITE DID NOT LOAD:', e.code ?? e.name, e.message));

const HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};
// addresses of the previous site
const OLD_FILES = {
  '/1.Investor Charter.pdf': '/docs/investor-charter.pdf',
  '/Investor complaints data for RA.pdf': '/docs/investor-complaints.pdf',
  '/MITC FORMAT.pdf': '/docs/mitc.pdf',
  '/TERMS & CONDITIONS .pdf': '/docs/terms-and-conditions.pdf',
};

/** Where an old address now lives, or null. Exported for the tests. */
export function moved(raw) {
  const url = new URL(raw, 'http://x');
  let path;
  try { path = decodeURIComponent(url.pathname); } catch { return null; }
  if (OLD_FILES[path]) return OLD_FILES[path];
  if (path === '/blog-detail.html') {
    const id = url.searchParams.get('id') ?? '';
    return /^[\w-]{1,24}$/.test(id) ? `/articles/${id}` : '/articles';
  }
  if (/^\/admin\/.*\.php$/.test(path)) return '/admin';
  return null;
}

http
  .createServer(async (req, res) => {
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
    const to = moved(req.url ?? '/');
    if (to) return res.writeHead(301, { Location: to }).end();
    if (/^\/admin(?:[/?]|$)/.test(req.url ?? '')) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    let handler;
    try {
      ({ handler } = await site);
    } catch {
      return res.writeHead(503, { 'Content-Type': 'text/plain' }).end('The website could not start. Please check the runtime log.');
    }
    handler(req, res);
  })
  .listen(Number(process.env.PORT ?? 3000), process.env.HOST, () => console.log('Kedar Oak site is running from', entry ? entry.pathname.split('/').slice(-3).join('/') : 'nothing'));
