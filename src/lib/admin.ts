// Admin panel logic: PIN, then password, then article changes. No framework and no environment here, so it can be tested directly.
// The sign-in part (sessions, PIN, password, limits) is the same as the Kesar Securities admin.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { clean } from "./articles.ts";

export interface Db {
  q<T = Record<string, unknown>>(sql: string, args?: unknown[]): Promise<T[]>;
  run(sql: string, args?: unknown[]): Promise<number>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}
export interface Request_ {
  db: Db;
  action: string;
  method: string;
  token?: string;
  csrf?: string;
  fetchSite?: string;
  contentType?: string;
  body?: string;
  ip: string;
  setupCode: string;
  now?: number;
}
export interface Result {
  status: number;
  body: unknown;
  token?: string;
  download?: string;
}
type Stage = "setup" | "pin" | "login" | "in";
interface Admin {
  username: string;
  pass_hash: string;
  pin_hash: string;
  version: number;
}
interface Session {
  id: string;
  csrf: string;
  gate_at: number;
  gate_ver: number;
  ver: number;
  born: number;
  seen: number;
}
type Input = Record<string, unknown>;

const IDLE = 7200,
  MAX = 43200,
  GATE = 600,
  WINDOW = 900,
  HOUR = 3600;
export const BODY_MAX = 3_000_000; // an image upload, base64; everything else is held to TEXT_MAX
const TEXT_MAX = 300_000,
  IMAGE_MAX = 2_000_000;

export class Stop extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/* ---------- secrets ---------- */
const sha = (s: string): string => createHash("sha256").update(s).digest("hex");
const derive = (secret: string, salt: Buffer): Promise<Buffer> =>
  new Promise((ok, no) =>
    scrypt(
      secret,
      salt,
      32,
      { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (e, k) => (e ? no(e) : ok(k)),
    ),
  );
export async function hash(secret: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await derive(secret, salt)).toString("base64")}`;
}
export async function matches(
  secret: string,
  stored: string,
): Promise<boolean> {
  const [kind, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const want = Buffer.from(key, "base64"),
    got = await derive(secret, Buffer.from(salt, "base64"));
  return want.length === got.length && timingSafeEqual(want, got);
}
const same = (a: string, b: string): boolean =>
  timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

/* ---------- input ---------- */
function text(i: Input, key: string, max: number, min = 1): string {
  const raw = i[key];
  // eslint-disable-next-line no-control-regex
  const v =
    typeof raw === "string"
      ? raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim()
      : "";
  if (v.length < min) throw new Stop(`Please fill in the ${key}.`);
  if (v.length > max)
    throw new Stop(`The ${key} is too long (limit ${max} characters).`);
  return v;
}
function passwordRule(v: unknown): string {
  if (typeof v !== "string" || v.length < 12 || v.length > 128)
    throw new Stop("Use a password of 12 to 128 characters.");
  return v;
}
function pinRule(v: unknown): string {
  if (typeof v !== "string" || !/^\d{4}$/.test(v))
    throw new Stop("The PIN is 4 digits.");
  return v;
}
function strongPin(pin: string): string {
  if (
    /^(\d)\1{3}$/.test(pin) ||
    [
      "1234",
      "4321",
      "0123",
      "2345",
      "3456",
      "4567",
      "5678",
      "6789",
      "1212",
      "2580",
    ].includes(pin)
  )
    throw new Stop("That PIN is too easy to guess.");
  return pin;
}
/** An article image is a file of the old site or an image uploaded through this panel. */
function imagePath(i: Input): string {
  const v = typeof i.image === "string" ? i.image.trim() : "";
  if (
    v === "" ||
    /^\/media\/\d{1,9}$/.test(v) ||
    /^assets\/article\/[\w-]{1,40}\.(png|jpe?g|webp)$/.test(v)
  )
    return v;
  throw new Stop("Please upload the image again.");
}
function dateRule(v: unknown, fallback: string): string {
  if (v === undefined || v === "") return fallback;
  if (
    typeof v !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
    Number.isNaN(Date.parse(v))
  )
    throw new Stop("Please pick a valid date.");
  return v;
}
/** Only JPEG, PNG and WebP, recognised by their first bytes rather than by what the browser claims. */
export function imageType(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (
    b
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return "image/png";
  if (
    b.subarray(0, 4).toString("ascii") === "RIFF" &&
    b.subarray(8, 12).toString("ascii") === "WEBP"
  )
    return "image/webp";
  return null;
}

/* ---------- articles ---------- */
interface Row {
  id: string;
  num: number;
  title: string;
  author: string;
  image: string;
  excerpt: string;
  content: string;
  date: string;
  deleted_at: string | null;
}
const LIST =
  "SELECT id, title, author, image, excerpt, DATE_FORMAT(date, '%Y-%m-%d') AS date FROM articles WHERE deleted_at IS NULL ORDER BY date DESC, num DESC";
async function article(db: Db, id: string): Promise<Row> {
  const [r] = await db.q<Row>(
    "SELECT id, num, title, author, image, excerpt, content, DATE_FORMAT(date, '%Y-%m-%d') AS date, deleted_at FROM articles WHERE id = ?",
    [id],
  );
  if (!r) throw new Stop("That article no longer exists.", 404);
  return r;
}
const utc = (ms: number): string =>
  new Date(ms).toISOString().slice(0, 19).replace("T", " ");
const fields = (i: Input, today: string) => {
  const content = clean(text(i, "content", TEXT_MAX));
  if (!content.replace(/<[^>]*>/g, "").trim())
    throw new Stop("Please write the article.");
  return {
    title: text(i, "title", 300),
    author: text(i, "author", 100, 0) || "Kedar Oak",
    excerpt: text(i, "excerpt", 600),
    content,
    image: imagePath(i),
    date: dateRule(i.date, today),
  };
};

/** Runs a change and records what it replaced, or does neither. */
const change = (
  db: Db,
  action: string,
  id: string | null,
  at: number,
  fn: (db: Db) => Promise<string | void>,
): Promise<void> =>
  db.tx(async (t) => {
    const before = id === null ? null : JSON.stringify(await article(t, id));
    const made = await fn(t);
    await t.run(
      "INSERT INTO audit (at, action, article, before_json) VALUES (?, ?, ?, ?)",
      [utc(at), action, made ?? id, before],
    );
  });

/* ---------- contact messages ---------- */
export async function contactAllowed(
  db: Db,
  ip: string,
  ms = Date.now(),
): Promise<boolean> {
  const now = Math.floor(ms / 1000),
    who = sha(ip);
  await db.run("DELETE FROM attempts WHERE at < ?", [now - HOUR]);
  await db.run("INSERT INTO attempts (kind, ip, at) VALUES ('contact', ?, ?)", [
    who,
    now,
  ]);
  const [mine] = await db.q<{ n: number }>(
    "SELECT COUNT(*) AS n FROM attempts WHERE kind = 'contact' AND ip = ? AND at > ?",
    [who, now - WINDOW],
  );
  const [all] = await db.q<{ n: number }>(
    "SELECT COUNT(*) AS n FROM attempts WHERE kind = 'contact' AND at > ?",
    [now - HOUR],
  );
  return Number(mine!.n) <= 5 && Number(all!.n) <= 100;
}
export const saveMessage = async (
  db: Db,
  d: { name: string; email: string; phone: string; message: string },
  ms = Date.now(),
): Promise<void> => {
  await db.run(
    "INSERT INTO messages (at, name, email, phone, message) VALUES (?, ?, ?, ?, ?)",
    [utc(ms), d.name, d.email, d.phone, d.message],
  );
};

/* ---------- one request ---------- */
export async function handle(r: Request_): Promise<Result> {
  try {
    return await route(r);
  } catch (e) {
    if (e instanceof Stop)
      return { status: e.status, body: { error: e.message } };
    console.error("admin:", (e as { code?: string }).code ?? (e as Error).name); // never the message: it can hold connection details
    return {
      status: 500,
      body: {
        error: "Something went wrong on the server. Nothing was changed.",
      },
    };
  }
}

async function route({
  db,
  action,
  method,
  token,
  csrf,
  fetchSite,
  contentType,
  body,
  ip,
  setupCode,
  now: ms = Date.now(),
}: Request_): Promise<Result> {
  const now = Math.floor(ms / 1000);
  const today = new Date(ms + 5.5 * HOUR * 1000).toISOString().slice(0, 10); // India date
  const admin = async (): Promise<Admin | undefined> =>
    (
      await db.q<Admin>(
        "SELECT username, pass_hash, pin_hash, version FROM admin WHERE id = 1",
      )
    )[0];

  /* session: the cookie holds a random token, the database only its hash */
  let s: Session | undefined, fresh: string | undefined;
  if (token && /^[\w-]{43}$/.test(token)) {
    s = (
      await db.q<Session>("SELECT * FROM sessions WHERE id = ?", [sha(token)])
    )[0];
    if (s && (now - s.seen > IDLE || now - s.born > MAX)) {
      await db.run("DELETE FROM sessions WHERE id = ?", [s.id]);
      s = undefined;
    }
  }
  const renew = async (with_: Partial<Session>): Promise<void> => {
    const old = s?.id;
    fresh = randomBytes(32).toString("base64url");
    s = {
      id: sha(fresh),
      csrf: randomBytes(32).toString("hex"),
      gate_at: 0,
      gate_ver: 0,
      ver: 0,
      born: now,
      seen: now,
      ...with_,
    };
    if (old) await db.run("DELETE FROM sessions WHERE id = ?", [old]);
    await db.run("DELETE FROM sessions WHERE seen < ? OR born < ?", [
      now - IDLE,
      now - MAX,
    ]);
    await db.run(
      "INSERT INTO sessions (id, csrf, gate_at, gate_ver, ver, born, seen) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [s.id, s.csrf, s.gate_at, s.gate_ver, s.ver, s.born, s.seen],
    );
  };
  const stage = async (): Promise<Stage> => {
    const a = await admin();
    if (!a) return "setup";
    if (s && s.ver === a.version) return "in";
    return s && s.gate_ver === a.version && now - s.gate_at < GATE
      ? "login"
      : "pin";
  };
  const need = async (want: Stage): Promise<void> => {
    if ((await stage()) !== want) throw new Stop("Please sign in again.", 401);
  };
  const reply = async (
    extra: Record<string, unknown> = {},
  ): Promise<Result> => ({
    status: 200,
    body: { ok: true, stage: await stage(), csrf: s?.csrf, ...extra },
    token: fresh,
  });

  /* failed tries are counted before they are checked, so parallel guesses cannot slip through */
  const who = sha(ip);
  const attempt = async (
    kind: string,
    perIp: number,
    overall: number,
  ): Promise<void> => {
    await db.run("DELETE FROM attempts WHERE at < ?", [now - HOUR]);
    await db.run("INSERT INTO attempts (kind, ip, at) VALUES (?, ?, ?)", [
      kind,
      who,
      now,
    ]);
    const [mine] = await db.q<{ n: number }>(
      "SELECT COUNT(*) AS n FROM attempts WHERE kind = ? AND ip = ? AND at > ?",
      [kind, who, now - WINDOW],
    );
    const [all] = await db.q<{ n: number }>(
      "SELECT COUNT(*) AS n FROM attempts WHERE kind = ? AND at > ?",
      [kind, now - HOUR],
    );
    if (Number(mine!.n) > perIp || Number(all!.n) > overall)
      throw new Stop("Too many tries. Please wait 15 minutes to an hour.", 429);
  };
  const passed = (kind: string): Promise<number> =>
    db.run("DELETE FROM attempts WHERE kind = ? AND ip = ?", [kind, who]);

  if (method === "GET") {
    if (action === "status") {
      if (!s) await renew({});
      else if (now - s.seen > 60)
        await db.run("UPDATE sessions SET seen = ? WHERE id = ?", [now, s.id]);
      const st = await stage();
      return {
        status: 200,
        body: {
          stage: st,
          csrf: s!.csrf,
          user: st === "in" ? (await admin())!.username : null,
        },
        token: fresh,
      };
    }
    if (!["all", "export", "health"].includes(action))
      throw new Stop("Not found.", 404);
    await need("in");
    if (action === "export")
      return {
        status: 200,
        body: {
          blogs: await db.q(
            "SELECT id, title, author, image, excerpt, content, DATE_FORMAT(date, '%Y-%m-%d') AS date FROM articles WHERE deleted_at IS NULL ORDER BY date DESC, num DESC",
          ),
        },
        download: `articles-${utc(ms).slice(0, 10)}.json`,
      };
    if (action === "health") {
      const [n] = await db.q<{ a: number; i: number }>(
        "SELECT (SELECT COUNT(*) FROM articles WHERE deleted_at IS NULL) AS a, (SELECT COUNT(*) FROM images) AS i",
      );
      return {
        status: 200,
        body: {
          database: "connected",
          articles: Number(n!.a),
          images: Number(n!.i),
          setupCodeCleared: setupCode === "",
        },
      };
    }
    return {
      status: 200,
      body: {
        live: await db.q(LIST),
        messages: await db.q(
          "SELECT id, DATE_FORMAT(at, '%Y-%m-%dT%H:%i:%sZ') AS at, name, email, phone, message, done FROM messages ORDER BY done, id DESC LIMIT 200",
        ),
        deleted: await db.q(
          "SELECT id, title FROM articles WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 100",
        ),
        log: await db.q(
          "SELECT DATE_FORMAT(at, '%Y-%m-%d %H:%i') AS at, action, article FROM audit ORDER BY id DESC LIMIT 20",
        ),
      },
    };
  }

  /* changes must come from our own page */
  if (method !== "POST") throw new Stop("Not allowed.", 405);
  if (!contentType?.startsWith("application/json"))
    throw new Stop("Not supported.", 415);
  if (
    !s ||
    (fetchSite && fetchSite !== "same-origin") ||
    !csrf ||
    !same(csrf, s.csrf)
  )
    throw new Stop("Page expired. Please reload.", 403);
  if ((body?.length ?? 0) > (action === "image" ? BODY_MAX : TEXT_MAX + 20_000))
    throw new Stop("Too much to send at once.", 413);
  let i: Input;
  try {
    const p: unknown = JSON.parse(body ?? "");
    if (!p || typeof p !== "object" || Array.isArray(p)) throw 0;
    i = p as Input;
  } catch {
    throw new Stop("Bad request.");
  }
  await db.run("UPDATE sessions SET seen = ? WHERE id = ?", [now, s.id]);

  switch (action) {
    case "setup": {
      await attempt("setup", 5, 15);
      await need("setup");
      if (setupCode.length < 20)
        throw new Stop(
          "Set SETUP_CODE (20 or more characters) on the server first.",
          503,
        );
      if (typeof i.code !== "string" || !same(i.code, setupCode))
        throw new Stop("That setup code is not right.", 403);
      const user = text(i, "username", 40, 3),
        pass = passwordRule(i.password),
        pin = strongPin(pinRule(i.pin));
      // the fixed id makes a second setup impossible, even in parallel
      await db.run(
        "INSERT INTO admin (id, username, pass_hash, pin_hash, version) VALUES (1, ?, ?, ?, 1)",
        [user, await hash(pass), await hash(pin)],
      );
      await passed("setup");
      return reply();
    }
    case "pin": {
      await need("pin");
      await attempt("pin", 5, 40);
      const a = (await admin())!;
      if (!(await matches(pinRule(i.pin), a.pin_hash)))
        throw new Stop("That PIN is not right.", 403);
      await passed("pin");
      await renew({ gate_at: now, gate_ver: a.version });
      return reply();
    }
    case "login": {
      await need("login");
      await attempt("login", 5, 40);
      const a = (await admin())!;
      const right = await matches(
        typeof i.password === "string" ? i.password.slice(0, 128) : "",
        a.pass_hash,
      ); // always runs, so timing says nothing about the name
      const name =
        typeof i.username === "string" &&
        same(i.username.trim().toLowerCase(), a.username.toLowerCase());
      if (!right || !name)
        throw new Stop("That name or password is not right.", 403);
      await passed("login");
      await renew({ ver: a.version });
      return reply();
    }
    case "logout":
      await renew({});
      return reply();
  }

  await need("in");
  switch (action) {
    case "get": {
      const a = await article(db, text(i, "id", 24));
      return reply({
        article: {
          id: a.id,
          title: a.title,
          author: a.author,
          image: a.image,
          excerpt: a.excerpt,
          content: clean(a.content),
          date: a.date,
        },
      });
    }
    case "image": {
      const raw =
        typeof i.data === "string"
          ? Buffer.from(i.data, "base64")
          : Buffer.alloc(0);
      const mime = imageType(raw);
      if (!mime) throw new Stop("Please choose a JPEG, PNG or WebP image.");
      if (raw.length > IMAGE_MAX)
        throw new Stop("That image is too large (limit 2 MB).", 413);
      await db.run("INSERT INTO images (mime, bytes, at) VALUES (?, ?, ?)", [
        mime,
        raw,
        utc(ms),
      ]);
      const [row] = await db.q<{ id: number }>("SELECT LAST_INSERT_ID() AS id");
      return reply({ path: `/media/${row!.id}` });
    }
    case "add": {
      const f = fields(i, today);
      let made = "";
      await change(db, "add", null, ms, async (t) => {
        const [top] = await t.q<{ n: number }>(
          "SELECT COALESCE(MAX(num), 0) + 1 AS n FROM articles FOR UPDATE",
        );
        made = `blog${Number(top!.n)}`;
        await t.run(
          "INSERT INTO articles (id, num, title, author, image, excerpt, content, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [
            made,
            Number(top!.n),
            f.title,
            f.author,
            f.image,
            f.excerpt,
            f.content,
            f.date,
          ],
        );
        return made;
      });
      return reply({ id: made });
    }
    case "update": {
      const id = text(i, "id", 24),
        f = fields(i, today);
      await change(db, "update", id, ms, async (t) => {
        await t.run(
          "UPDATE articles SET title = ?, author = ?, image = ?, excerpt = ?, content = ?, date = ? WHERE id = ?",
          [f.title, f.author, f.image, f.excerpt, f.content, f.date, id],
        );
      });
      break;
    }
    case "delete":
    case "restore": {
      const id = text(i, "id", 24);
      await change(db, action, id, ms, async (t) => {
        await t.run("UPDATE articles SET deleted_at = ? WHERE id = ?", [
          action === "delete" ? utc(ms) : null,
          id,
        ]);
      });
      break;
    }
    case "message-done":
    case "message-delete": {
      if (typeof i.id !== "number" || !Number.isSafeInteger(i.id))
        throw new Stop("Bad request.");
      const n =
        action === "message-done"
          ? await db.run("UPDATE messages SET done = ? WHERE id = ?", [
              i.done === true ? 1 : 0,
              i.id,
            ])
          : await db.run("DELETE FROM messages WHERE id = ?", [i.id]);
      if (!n && action === "message-delete")
        throw new Stop("That message no longer exists.", 404);
      await db.run(
        "INSERT INTO audit (at, action, article, before_json) VALUES (?, ?, ?, NULL)",
        [utc(ms), action, String(i.id)],
      ); // personal details are not copied into the log
      break;
    }
    case "credentials": {
      await attempt("login", 5, 40);
      const a = (await admin())!;
      if (
        !(await matches(
          typeof i.current === "string" ? i.current : "",
          a.pass_hash,
        ))
      )
        throw new Stop("Your current password is not right.", 403);
      await passed("login");
      const pass = i.password ? passwordRule(i.password) : null,
        pin = i.pin ? strongPin(pinRule(i.pin)) : null;
      if (pass === null && pin === null)
        throw new Stop("Enter a new password or a new PIN.");
      // the new version signs out every other device
      await db.run(
        "UPDATE admin SET pass_hash = ?, pin_hash = ?, version = version + 1 WHERE id = 1",
        [
          pass === null ? a.pass_hash : await hash(pass),
          pin === null ? a.pin_hash : await hash(pin),
        ],
      );
      await renew({ ver: a.version + 1 });
      break;
    }
    default:
      throw new Stop("Not found.", 404);
  }
  return reply();
}
