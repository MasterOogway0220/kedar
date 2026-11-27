import type { APIRoute } from 'astro';
import { CONTACT_TO, SMTP_HOST, SMTP_PASS, SMTP_PORT, SMTP_USER } from 'astro:env/server';
import { contactAllowed, saveMessage } from '../../lib/admin';
import { json, sendContact } from '../../lib/contact';
import { sendMail } from '../../lib/mail';
import { port, store } from '../../lib/store';
export const prerender = false;

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  // browsers set Origin and Sec-Fetch-Site themselves, whatever proxy sits in front
  const h = request.headers, site = h.get('sec-fetch-site'), origin = h.get('origin');
  const own = site ? site === 'same-origin' : !!origin && URL.canParse(origin) && [url.host, h.get('host')].includes(new URL(origin).host);
  if (!own) return json({ status: 403, body: { success: false, message: 'Not allowed.' } });
  if (!h.get('content-type')?.startsWith('application/json')) return json({ status: 415, body: { success: false, message: 'Not supported.' } });
  const raw = await request.text();
  if (raw.length > 10_000) return json({ status: 413, body: { success: false, message: 'Message too long.' } });
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return json({ status: 400, body: { success: false, message: 'Bad request.' } }); }
  const db = store(), user = SMTP_USER, pass = SMTP_PASS;
  return json(await sendContact(data, {
    allow: db ? () => contactAllowed(db, clientAddress) : undefined,
    save: db ? (d) => saveMessage(db, d) : undefined,
    mail: user && pass ? (d) => sendMail(d, { host: SMTP_HOST, port: port(SMTP_PORT, 465, 'SMTP_PORT'), user, pass, to: CONTACT_TO }) : undefined,
  }));
};
