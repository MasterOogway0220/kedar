# Going live on Hostinger (kedaroak.in)

Same route as the Kesar Securities site: one Node.js app serves the whole website, the admin and the contact form.

## 1. Database (once)

1. hPanel > Databases > MySQL: create a database and a user with a strong password.
2. phpMyAdmin > select that database > Import > `db/install.sql`. It creates the tables and loads the 45 existing articles. Running it twice changes nothing.

## 2. The app

1. On your computer: `npm run package`. This checks the types, builds, runs the tests and makes `deploy/kedar-site.zip` (all packages inside, nothing to install on the host).
2. hPanel > Websites > Node.js app (Business or Cloud plan) > add the app for kedaroak.in, upload the ZIP.
   - Framework: Other. Entry file: `server.js`. Output directory: leave empty (Kesar's first upload failed with `dist` here).
   - Node version 22 or newer.
3. Environment variables, as listed in `.env.example`: `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_NAME`, `DB_USER`, `DB_PASS`, `DB_TLS=off`, and a `SETUP_CODE` of 20+ random characters. Add `SMTP_USER` / `SMTP_PASS` (a Hostinger mailbox on kedaroak.in) if messages should also be emailed; without them they are saved in the admin panel only.
4. Deploy. The runtime log should say `Kedar Oak site is running from site/server/entry.mjs`. If it says `SITE DID NOT LOAD`, the ZIP was unpacked wrongly.

## 3. Admin login (once)

1. Open https://kedaroak.in/admin, enter the setup code, choose a user name, a password (12+ characters) and a 4-digit PIN.
2. Remove `SETUP_CODE` from the environment variables and redeploy. The setup screen never comes back once a login exists.

## 4. Old site

- Old addresses (`/blogs.html`, `/blog-detail.html?id=...`, `/galler.html`, the old PDF names, `/admin/*.php`) redirect to the new pages.
- Delete the old PHP files and **admin.zip** from the server: `admin/config.php` contains a live Gemini API key and the admin password `kedar`. Rotate that key in Google AI Studio.

## Changing articles

Everything is in /admin: write, edit (visual editor, or HTML for articles with tables), delete and bring back, upload images (resized in the browser, stored in the database so a redeploy cannot lose them), read and clear contact messages, download a JSON backup.
