# PROGRESS

**Goal:** redesign Kedar D. Oak's site (SEBI RA, INH000001055) for kedaroak.in, theme inspired by razorpay.com/sprint/26, built like the Kesar Securities project (`../New folder (2)`) and deployed the same way (Hostinger Node.js app).
**Status:** all pages, admin and deploy package built and verified locally. Not committed (no git repo yet), not deployed. **Updated:** 2026-11-27

## Run it

- `npm install`, then `npm run dev`. With a database: set the variables from `.env.example`.
- `npm run verify` = types + build + tests. `npm run package` = verify + `deploy/kedar-site.zip`.
- Admin tests need a throwaway MySQL with `db/install.sql`: `TEST_DB_PORT=3307 TEST_DB_NAME=kedar TEST_DB_USER=root npm test`.
- Going live: `db/SETUP.md`.

## Layout

- `src/config/site.ts` every fact and line of copy. `src/data/articles.json` the old articles (fallback when no database, and the seed for `db/install.sql` via `node db/make-install.mjs`).
- Pages: `/` (rendered per visit: latest articles), `/articles`, `/articles/[id]` (per visit), `/gallery`, `/contact`, `/accessibility`, `/sitemap`, `/404`, `/admin` (React). APIs: `/api/admin/[action]`, `/api/contact`, `/media/[id]` (uploaded images from the database).
- `src/lib/admin.ts` admin logic (sign-in part copied from Kesar), `articles.ts` reads + HTML sanitising, `contact.ts`, `mail.ts`, `db.ts`, `store.ts`. `src/lib/motion.ts` all scroll/pointer effects.
- Styles: `site.css` (tokens, home), `pages.css` (inner pages), `motion.css` (effect hooks), `admin.css`.
- `server.js` security headers + old-address redirects. CSP comes from astro.config.mjs.
- `files/` is the untouched old site (gitignored: holds a live API key).

## Decisions

- One Node app for everything (articles must change without a rebuild). Uploaded images in MySQL, not on disk: Hostinger redeploys replace the app folder.
- Article HTML is sanitised on save and again on display (old content included). Quill's getSemanticHTML is not used: it turns spaces into &nbsp; (and has the npm audit advisory).
- Editor has a Visual/HTML switch: 7 old articles have tables that Quill would drop.
- Portrait is a pre-made WebP file, not `<Image>`: per-visit pages would need sharp on the host.
- Motion off for reduced motion and the "Stop Animations" setting; pins and pointer effects only with a mouse and 900px+.
- Hero chart is a made-up drawing, so it never shows prices or values.

## Verified (2026-11-27)

astro check 0 errors; 15 tests (11 on real MySQL 8.4: setup once, PIN then password, CSRF/cross-site/JSON checks, add/update/delete/restore, image byte checks, messages, lockout after 5 PINs, sign-out); browser: admin sign-in, publish with image upload, article live on home and its page; contact errors per field, saved to DB, cross-site 403; gallery viewer keys/Escape/focus return; axe WCAG 2.2 AA clean on 9 pages; no horizontal overflow at 375 on all 45 articles and every page; reduced motion: no pins, nothing hidden; ZIP unpacked to an empty folder, run without node_modules from another directory: all routes, contact, admin, 0 console errors; no test secrets inside.

## Not verified / open

- Hostinger itself, real email (needs SMTP mailbox), a real phone.
- axe flags the philosophy words and the hero text only while the scroll effect has them dimmed; at rest both pass.
- Old data: article blog49's title contains the newspaper header text; blog8 has no text, only the clipping. Fix in /admin.
- npm audit: 1 low (quill export function, not used).
- Owner to do: rotate the Gemini key in files/admin/config.php, delete admin.zip and the PHP admin from the live server.

## 2026-11-27 later
- 3D scroll dive tried as two previews (whole-page flight, long intro); owner chose to keep the simpler homepage. Previews, Three.js and dive code removed.
- Inner page header redesigned (src/components/PageHead.astro, src/styles/phead.css): breadcrumb + page number bar, title beside outlined number, candle strip that rises on load, facts strip.
