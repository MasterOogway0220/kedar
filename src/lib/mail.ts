// Contact emails through the site's own mailbox (Hostinger email), over SMTP.
import { createTransport } from 'nodemailer';
import type { Contact } from './contact.ts';

export interface Smtp { host: string; port: number; user: string; pass: string; to: string; plain?: boolean }

/** Plain text only. The visitor's address is used for Reply-To and nothing else: no auto-reply, so the form cannot mail strangers. */
export async function sendMail(d: Contact, o: Smtp): Promise<boolean> {
  const line = (v: string): string => v.replace(/[\r\n]+/g, ' ');
  const box = createTransport({
    host: o.host, port: o.port, secure: o.port === 465, requireTLS: !o.plain, auth: { user: o.user, pass: o.pass },
    connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 10_000, disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    const r = await box.sendMail({
      from: { name: 'kedaroak.in', address: o.user }, to: o.to, replyTo: { name: line(d.name), address: line(d.email) },
      subject: `Website message from ${line(d.name)}`.slice(0, 150),
      text: `Name: ${line(d.name)}\nEmail: ${line(d.email)}\nMobile: ${line(d.phone) || '-'}\n\n${d.message}\n\nSent from the contact form on kedaroak.in`,
    });
    return r.accepted.length > 0;
  } finally { box.close(); }
}
