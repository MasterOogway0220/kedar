import type { APIRoute } from 'astro';
import { SETUP_CODE } from 'astro:env/server';
import { BODY_MAX, handle } from '../../../lib/admin';
import { store } from '../../../lib/store';

export const prerender = false;
const head = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };

export const ALL: APIRoute = async ({ params, request, cookies, url, clientAddress }) => {
  const db = store();
  if (!db) return new Response('{"error":"The database is not connected yet."}', { status: 503, headers: head });
  const secure = url.protocol === 'https:', name = secure ? '__Host-kedar' : 'kedar', h = request.headers;
  if (Number(h.get('content-length') ?? 0) > BODY_MAX) return new Response('{"error":"Too much to send at once."}', { status: 413, headers: head });
  const r = await handle({
    db, action: params.action ?? '', method: request.method, token: cookies.get(name)?.value,
    csrf: h.get('x-csrf') ?? undefined, fetchSite: h.get('sec-fetch-site') ?? undefined, contentType: h.get('content-type') ?? undefined,
    body: request.method === 'POST' ? await request.text() : undefined, ip: clientAddress, setupCode: SETUP_CODE ?? '',
  });
  if (r.token) cookies.set(name, r.token, { path: '/', httpOnly: true, secure, sameSite: 'strict' });
  return new Response(JSON.stringify(r.body), { status: r.status, headers: r.download ? { ...head, 'Content-Disposition': `attachment; filename="${r.download}"` } : head });
};
