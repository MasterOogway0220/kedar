// Run: npm test. The admin part needs a throwaway MySQL with db/install.sql imported:
//   TEST_DB_PORT=3307 TEST_DB_NAME=kedar TEST_DB_USER=root npm test
import test from "node:test";
import assert from "node:assert/strict";
import { clean } from "./articles.ts";
import {
  handle,
  hash,
  imageType,
  matches,
  type Db,
  type Result,
} from "./admin.ts";
import { checkContact, sendContact } from "./contact.ts";
import { connect } from "./db.ts";

const port = Number(process.env.TEST_DB_PORT ?? 0);
const CODE = "setup-code-for-tests-only",
  GOOD = {
    code: CODE,
    username: "Editor",
    password: "a-long-test-password",
    pin: "7391",
  };
const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c90000000049454e44ae426082",
  "hex",
);

test("article HTML: only safe tags survive", () => {
  const out = clean(
    '<h1>T</h1><p onclick="x()" style="color:red" class="c">a<script>alert(1)</script><img src=x onerror=alert(1)></p><a href="javascript:alert(1)">j</a><a href="https://x.in">ok</a><table class="table"><tr><th>h</th><td>d</td></tr></table><iframe src="https://e.com"></iframe>',
  );
  assert.equal(
    out,
    '<h2>T</h2><p>a</p><a rel="noopener nofollow" target="_blank">j</a><a href="https://x.in" rel="noopener nofollow" target="_blank">ok</a><table><tr><th>h</th><td>d</td></tr></table>',
  );
});
test("images: recognised by their bytes", () => {
  assert.equal(imageType(PNG), "image/png");
  assert.equal(imageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(imageType(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(imageType(Buffer.from("GIF89a")), null);
});
test("secrets: salted, verified, never plain", async () => {
  const a = await hash("7391"),
    b = await hash("7391");
  assert.notEqual(a, b);
  assert.ok(!a.includes("7391"));
  assert.ok(await matches("7391", a));
  assert.ok(!(await matches("7392", a)));
});
test("contact: checks each field, phone optional, honeypot quiet", async () => {
  const ok = {
    name: "Asha",
    email: "a@b.in",
    phone: "",
    message: "Please call me back.",
  };
  assert.equal(checkContact(ok), null);
  assert.equal(checkContact({ ...ok, phone: "98207 69466" }), null);
  assert.equal(checkContact({ ...ok, phone: "12345" })?.field, "phone");
  assert.equal(checkContact({ ...ok, email: "a@b" })?.field, "email");
  assert.equal(checkContact({ ...ok, message: "hi" })?.field, "message");
  let saved = 0;
  assert.equal(
    (
      await sendContact(
        { ...ok, company: "bot" },
        { save: async () => void saved++ },
      )
    ).status,
    200,
  );
  assert.equal(saved, 0, "bots are not saved");
  assert.equal(
    (await sendContact(ok, { save: async () => void saved++ })).status,
    200,
  );
  assert.equal(saved, 1);
  assert.equal(
    (await sendContact(ok, {})).status,
    502,
    "nowhere to deliver is an error, not a fake success",
  );
  assert.equal(
    (
      await sendContact(ok, {
        save: async () => {
          throw new Error("down");
        },
        mail: async () => true,
      })
    ).status,
    200,
    "mail alone is enough",
  );
});

class Client {
  token?: string;
  csrf = "";
  db: Db;
  ip: string;
  setup = CODE;
  constructor(db: Db, ip: string) {
    this.db = db;
    this.ip = ip;
  }
  async go(
    action: string,
    o: {
      method?: string;
      body?: unknown;
      csrf?: string;
      site?: string;
      type?: string;
    } = {},
  ): Promise<Result & { d: Record<string, any> }> {
    const r = await handle({
      db: this.db,
      action,
      method: o.method ?? (o.body !== undefined ? "POST" : "GET"),
      token: this.token,
      csrf: o.csrf ?? this.csrf,
      fetchSite: o.site ?? "same-origin",
      contentType: o.type ?? "application/json",
      body: JSON.stringify(o.body),
      ip: this.ip,
      setupCode: this.setup,
    });
    if (r.token) this.token = r.token;
    const d = r.body as Record<string, any>;
    if (d?.csrf) this.csrf = d.csrf as string;
    return { ...r, d };
  }
  get = (a: string) => this.go(a);
  post = (a: string, body: unknown) => this.go(a, { body });
  async signIn() {
    await this.get("status");
    await this.post("pin", { pin: GOOD.pin });
    return this.post("login", { username: "Editor", password: GOOD.password });
  }
}

test(
  "admin on MySQL",
  { skip: !port && "set TEST_DB_PORT to run" },
  async (t) => {
    const db = connect({
      host: "127.0.0.1",
      port,
      name: process.env.TEST_DB_NAME ?? "kedar",
      user: process.env.TEST_DB_USER ?? "root",
      pass: process.env.TEST_DB_PASS ?? "",
      tls: "off",
    });
    for (const n of [
      "admin",
      "attempts",
      "audit",
      "sessions",
      "messages",
      "images",
    ])
      await db.run("DELETE FROM " + n);
    await db.run(
      "DELETE FROM articles WHERE num > 50",
    );
    await db.run("UPDATE articles SET deleted_at = NULL");
    const c = new Client(db, "1.1.1.1");
    const ok = (n: string, f: () => Promise<void>) => t.test(n, f);
    const NEW = {
      title: "Test article",
      author: "",
      date: "2026-11-27",
      excerpt: "A short summary.",
      content: "<p>Body <script>alert(1)</script><strong>bold</strong></p>",
      image: "",
    };

    await ok("setup: once, with the code, strong secrets only", async () => {
      assert.equal((await c.get("status")).d.stage, "setup");
      assert.equal(
        (await c.post("setup", { ...GOOD, code: "wrong" })).status,
        403,
      );
      assert.equal(
        (await c.post("setup", { ...GOOD, pin: "1234" })).status,
        400,
      );
      assert.equal(
        (await c.post("setup", { ...GOOD, password: "short" })).status,
        400,
      );
      assert.equal((await c.post("setup", GOOD)).status, 200);
      assert.equal(
        (await c.post("setup", GOOD)).status,
        401,
        "a second setup is refused",
      );
      await db.run("DELETE FROM attempts");
    });
    await ok(
      "nothing opens before signing in; PIN first, then password",
      async () => {
        const x = new Client(db, "2.2.2.2");
        assert.equal((await x.get("status")).d.stage, "pin");
        for (const a of ["all", "export", "health"])
          assert.equal((await x.get(a)).status, 401, a);
        for (const a of ["login", "add", "update", "delete", "image", "get"])
          assert.equal(
            (await x.post(a, { id: "blog50", ...NEW })).status,
            401,
            a,
          );
        assert.equal((await x.post("pin", { pin: "0000" })).status, 403);
        assert.equal((await x.post("pin", { pin: GOOD.pin })).d.stage, "login");
        assert.equal(
          (
            await x.post("login", {
              username: "Editor",
              password: "wrong-password-123",
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await x.post("login", {
              username: "editor",
              password: GOOD.password,
            })
          ).d.stage,
          "in",
          "name is not case sensitive",
        );
        await db.run("DELETE FROM attempts");
      },
    );
    await ok("changes need our page: CSRF token, same site, JSON", async () => {
      assert.equal((await c.signIn()).d.stage, "in");
      assert.equal(
        (await c.go("add", { body: NEW, csrf: "nope" })).status,
        403,
      );
      assert.equal(
        (await c.go("add", { body: NEW, site: "cross-site" })).status,
        403,
      );
      assert.equal(
        (await c.go("add", { body: NEW, type: "text/plain" })).status,
        415,
      );
    });
    await ok("the list is the 45 imported articles, newest first", async () => {
      const d = (await c.get("all")).d;
      assert.equal(d.live.length, 45);
      assert.equal(d.live[0].id, "blog50");
      assert.ok(
        d.live.every(
          (a: { date: string }, i: number) =>
            i === 0 || d.live[i - 1].date >= a.date,
        ),
      );
    });
    await ok(
      "add: cleaned, numbered, author defaults, shows in the list",
      async () => {
        const r = await c.post("add", NEW);
        assert.equal(r.status, 200);
        assert.equal(r.d.id, "blog51");
        const a = (await c.post("get", { id: "blog51" })).d.article;
        assert.equal(a.content, "<p>Body <strong>bold</strong></p>");
        assert.equal(a.author, "Kedar Oak");
        assert.equal(
          (await c.post("add", { ...NEW, content: "<p> </p>" })).status,
          400,
          "empty article refused",
        );
        assert.equal(
          (await c.post("add", { ...NEW, image: "https://evil.com/x.png" }))
            .status,
          400,
          "outside images refused",
        );
        assert.equal(
          (await c.post("add", { ...NEW, date: "2026-13-45" })).status,
          400,
        );
      },
    );
    await ok("images: real ones stored, anything else refused", async () => {
      const r = await c.post("image", { data: PNG.toString("base64") });
      assert.match(r.d.path, /^\/media\/\d+$/);
      const [img] = await db.q<{ mime: string; bytes: Buffer }>(
        "SELECT mime, bytes FROM images",
      );
      assert.equal(img!.mime, "image/png");
      assert.ok(Buffer.from(img!.bytes).equals(PNG));
      assert.equal(
        (
          await c.post("image", {
            data: Buffer.from("<svg/onload=alert(1)>").toString("base64"),
          })
        ).status,
        400,
      );
      assert.equal(
        (await c.post("update", { ...NEW, id: "blog51", image: r.d.path }))
          .status,
        200,
      );
    });
    await ok("update, delete, restore, all logged", async () => {
      assert.equal(
        (await c.post("update", { ...NEW, id: "blog51", title: "Renamed" }))
          .status,
        200,
      );
      assert.equal(
        (await c.post("get", { id: "blog51" })).d.article.title,
        "Renamed",
      );
      assert.equal(
        (await c.post("update", { ...NEW, id: "nope" })).status,
        404,
      );
      await c.post("delete", { id: "blog51" });
      let d = (await c.get("all")).d;
      assert.ok(!d.live.some((a: { id: string }) => a.id === "blog51"));
      assert.deepEqual(
        d.deleted.map((a: { id: string }) => a.id),
        ["blog51"],
      );
      await c.post("restore", { id: "blog51" });
      d = (await c.get("all")).d;
      assert.ok(d.live.some((a: { id: string }) => a.id === "blog51"));
      assert.deepEqual(
        d.log.slice(0, 5).map((l: { action: string }) => l.action),
        ["restore", "delete", "update", "update", "add"],
      );
    });
    await ok("messages: listed, marked, deleted", async () => {
      await db.run(
        "INSERT INTO messages (at, name, email, phone, message) VALUES (NOW(), 'Asha', 'a@b.in', '', 'Please call me back.')",
      );
      const [m] = (await c.get("all")).d.messages;
      assert.equal(m.name, "Asha");
      await c.post("message-done", { id: m.id, done: true });
      assert.equal((await c.get("all")).d.messages[0].done, 1);
      assert.equal((await c.post("message-delete", { id: m.id })).status, 200);
      assert.equal((await c.post("message-delete", { id: m.id })).status, 404);
    });
    await ok("five wrong PINs lock that visitor out", async () => {
      const x = new Client(db, "3.3.3.3");
      await x.get("status");
      for (let i = 0; i < 5; i++)
        assert.equal((await x.post("pin", { pin: "0000" })).status, 403);
      assert.equal(
        (await x.post("pin", { pin: GOOD.pin })).status,
        429,
        "even the right PIN waits",
      );
    });
    await ok("sign out ends the session", async () => {
      await c.post("logout", {});
      assert.equal((await c.get("all")).status, 401);
    });
    await db.run("DELETE FROM articles WHERE num > 50");
    await (db as Db & { end(): Promise<void> }).end();
  },
);
