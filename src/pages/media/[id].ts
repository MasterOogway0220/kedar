// Images uploaded through the admin panel. They live in the database, so a redeploy cannot lose them.
import type { APIRoute } from 'astro';
import { store } from '../../lib/store';
export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const db = store(), id = params.id ?? '';
  if (!db || !/^\d{1,9}$/.test(id)) return new Response('Not found', { status: 404 });
  const [img] = await db.q<{ mime: string; bytes: Buffer }>('SELECT mime, bytes FROM images WHERE id = ?', [Number(id)]);
  if (!img) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(img.bytes), {
    headers: { 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" },
  });
};
