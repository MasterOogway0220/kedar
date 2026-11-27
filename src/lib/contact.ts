// Contact form: checks the input, then saves and/or emails it. No framework here, so it can be tested directly.
export interface Contact { name: string; email: string; phone: string; message: string }
export interface Reply { status: number; body: Record<string, unknown> }
export interface Delivery {
  allow?: () => Promise<boolean>; // false when this visitor has sent too many
  save?: (d: Contact) => Promise<void>;
  mail?: (d: Contact) => Promise<boolean>;
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const SORRY = 'Your message did not send. Please try again, or call +91 98207 69466.';

export function checkContact(d: Contact): { field: keyof Contact; error: string } | null {
  if (d.name.length < 2) return { field: 'name', error: 'Please enter your name (at least 2 characters).' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return { field: 'email', error: 'Please enter a valid email address.' };
  if (d.phone && !/^(\+91[ -]?)?[6-9]\d{9}$/.test(d.phone.replace(/\s/g, ''))) return { field: 'phone', error: 'Please enter a valid 10-digit mobile number, or leave it empty.' };
  if (d.message.length < 10) return { field: 'message', error: 'Please write a message of at least 10 characters.' };
  return null;
}

/** Saved first, then emailed. It counts as received when at least one of the two worked. */
export async function sendContact(input: unknown, { allow, save, mail }: Delivery): Promise<Reply> {
  const i = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  if (str(i.company, 10)) return { status: 200, body: { success: true } }; // honeypot: bots get a quiet success
  const d: Contact = { name: str(i.name, 100), email: str(i.email, 200), phone: str(i.phone, 16), message: str(i.message, 2000) };
  const bad = checkContact(d);
  if (bad) return { status: 400, body: { success: false, message: bad.error, field: bad.field } };
  const tryIt = async (what: string, f: () => Promise<boolean | void>): Promise<boolean> => {
    try { return (await f()) !== false; } catch (e) {
      console.error('contact:', what, (e as { code?: string }).code ?? (e as Error).name); // never the message or the visitor's details
      return false;
    }
  };
  if (allow) {
    try {
      if (!(await allow())) return { status: 429, body: { success: false, message: 'You have sent several messages already. Please call +91 98207 69466.' } };
    } catch { /* the limit lives in the database: if that is down, let the email go */ }
  }
  const saved = save ? await tryIt('save', () => save(d)) : false;
  const mailed = mail ? await tryIt('mail', () => mail(d)) : false;
  return saved || mailed ? { status: 200, body: { success: true } } : { status: 502, body: { success: false, message: SORRY } };
}

export const json = (r: Reply): Response =>
  new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
