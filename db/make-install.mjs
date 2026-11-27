// Writes db/install.sql: the tables plus the 45 articles of the old site. Run: node db/make-install.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import mysql from 'mysql2';

const root = new URL('..', import.meta.url);
const { blogs } = JSON.parse(readFileSync(new URL('src/data/articles.json', root), 'utf8'));
const rows = blogs.map((b) =>
  '(' + [b.id, Number(b.id.replace(/\D/g, '')), b.title, b.author || 'Kedar Oak', b.image, b.excerpt, b.content, b.date].map((v) => mysql.escape(v)).join(', ') + ')');
const sql = readFileSync(new URL('db/schema.sql', root), 'utf8') +
  '\nINSERT IGNORE INTO articles (id, num, title, author, image, excerpt, content, date) VALUES\n' + rows.join(',\n') + ';\n';
writeFileSync(new URL('db/install.sql', root), sql);
console.log(`db/install.sql: ${rows.length} articles`);
