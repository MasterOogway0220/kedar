// Articles admin: sign in (PIN, then password), then write, edit, delete and restore articles and read messages.
// The sign-in flow and the call() helper follow the Kesar Securities admin; the screens follow kedaroak.in.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import type Quill from "quill";
import "quill/dist/quill.snow.css";

type Stage = "setup" | "pin" | "login" | "in";
type View = "articles" | "messages" | "deleted" | "settings";
interface Status {
  stage: Stage;
  csrf: string;
  user: string | null;
}
interface Item {
  id: string;
  title: string;
  author: string;
  image: string;
  excerpt: string;
  date: string;
}
interface Full extends Item {
  content: string;
}
interface Message {
  id: number;
  at: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  done: number;
}
interface Data {
  live: Item[];
  messages: Message[];
  deleted: { id: string; title: string }[];
  log: { at: string; action: string; article: string | null }[];
}
type Fields = Record<string, unknown>;

let csrf = "";
async function call<T>(action: string, body?: Fields): Promise<T> {
  const r = await fetch(
    "/api/admin/" + action,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRF": csrf },
          body: JSON.stringify(body),
        },
  );
  const d = (await r
    .json()
    .catch(() => ({ error: "The server sent an unexpected reply." }))) as T & {
    error?: string;
    csrf?: string;
  };
  if (!r.ok)
    throw Object.assign(new Error(d.error ?? "Something went wrong."), {
      status: r.status,
    });
  if (d.csrf) csrf = d.csrf;
  return d;
}
const message = (e: unknown): string =>
  e instanceof Error ? e.message : "Something went wrong.";
const day = (d?: string): string => {
  const t = new Date(d ?? "");
  return Number.isNaN(+t)
    ? ""
    : t.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      });
};
const src = (p: string): string => (p.startsWith("/") ? p : "/" + p);
const todayIndia = (): string =>
  new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const pad = (n: number): string => String(n).padStart(2, "0");

/** Shrinks a photo in the browser so uploads stay small: longest side 2000 px, JPEG, under 2 MB. */
async function shrink(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type))
    throw new Error("Please choose a JPEG, PNG or WebP image.");
  if (file.size > 25 * 1024 * 1024)
    throw new Error("That file is too large (limit 25 MB).");
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; // transparent PNGs become white, not black
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.86, 0.75, 0.6]) {
    const url = c.toDataURL("image/jpeg", q);
    if (url.length * 0.75 < 1_900_000) return url.slice(url.indexOf(",") + 1);
  }
  throw new Error(
    "That image is too detailed to upload. Please use a smaller one.",
  );
}

/** Every form shows the server's own message and cannot be submitted twice. */
function Form({
  className,
  button,
  onSend,
  children,
  extra,
  wide,
}: {
  className?: string;
  button: string;
  onSend: (f: Fields) => Promise<void>;
  children: ReactNode;
  extra?: ReactNode;
  wide?: boolean;
}) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setErr("");
    setBusy(true);
    try {
      await onSend(Object.fromEntries(new FormData(form)));
    } catch (x) {
      setErr(message(x));
      form.querySelector<HTMLInputElement>("input[type=password]")?.select();
    }
    setBusy(false);
  }
  return (
    <form className={className} onSubmit={send} noValidate>
      {children}
      <p className="err" role="alert">
        {err}
      </p>
      <div className="row">
        <button
          className={wide ? "btn btn--wide" : "btn"}
          type="submit"
          disabled={busy}
        >
          {busy ? "Working…" : button}
        </button>
        {extra}
      </div>
    </form>
  );
}
const Field = ({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) => (
  <label className="field">
    <span className="field__l">{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);
const Pin = ({ focus }: { focus?: boolean }) => (
  <input
    className="pin"
    name="pin"
    type="password"
    inputMode="numeric"
    maxLength={4}
    autoComplete="off"
    autoFocus={focus}
    onInput={(e) => {
      e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "");
    }}
  />
);

/** Sign-in screens: a blue grid panel with the step, and the form. */
function Gate({
  step,
  title,
  hint,
  children,
}: {
  step: string;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <main className="gate">
      <section className="gate__side" aria-hidden="true">
        <p className="mono">
          Kedar Oak <span>/admin</span>
        </p>
        <p className="gate__step">{step}</p>
        <p className="mono">SEBI Reg. INH000001055</p>
      </section>
      <section className="gate__main">
        <div className="gate__box">
          <p className="mono">{step}</p>
          <h1>{title}</h1>
          <p className="hint">{hint}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

/** Rich text with Quill, or the HTML itself (for tables, which the visual editor does not keep). */
function Body({
  initial,
  onChange,
}: {
  initial: string;
  onChange: (html: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(initial);
  const [mode, setMode] = useState<"visual" | "html">(
    /<table/i.test(initial) ? "html" : "visual",
  );
  useEffect(() => {
    if (mode !== "visual" || !box.current) return;
    let live = true,
      ed: Quill | null = null;
    const host = box.current;
    void import("quill").then(({ default: Q }) => {
      if (!live) return;
      host.innerHTML = "<div></div>";
      ed = new Q(host.firstElementChild as HTMLElement, {
        theme: "snow",
        modules: {
          toolbar: [
            [{ header: [2, 3, 4, false] }],
            ["bold", "italic", "underline"],
            [{ list: "ordered" }, { list: "bullet" }],
            ["blockquote", "link"],
            ["clean"],
          ],
        },
        placeholder: "Write the article here…",
      });
      host.querySelectorAll(".ql-picker-label").forEach((l) => l.setAttribute("aria-label", "Text style")); // Quill leaves its dropdown unnamed
      ed.clipboard.dangerouslyPasteHTML(html); // the server cleans every article before saving and before showing it
      ed.on("text-change", () => {
        const v = ed!.root.innerHTML;
        setHtml(v);
        onChange(v);
      }); // not getSemanticHTML(): it turns every space into &nbsp;
    });
    return () => {
      live = false;
      ed = null;
      host.innerHTML = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  return (
    <div className="body">
      <div className="body__bar">
        <span className="field__l">Article</span>
        <div className="seg" role="group" aria-label="Editor">
          <button
            type="button"
            aria-pressed={mode === "visual"}
            onClick={() => setMode("visual")}
          >
            Visual
          </button>
          <button
            type="button"
            aria-pressed={mode === "html"}
            onClick={() => setMode("html")}
          >
            HTML
          </button>
        </div>
      </div>
      {/<table/i.test(html) && (
        <p className="note">
          This article has a table. Edit it in HTML, or the visual editor may
          lose the table.
        </p>
      )}
      {mode === "visual" ? (
        <div ref={box} className="quill-box" />
      ) : (
        <textarea
          className="code"
          aria-label="Article HTML"
          value={html}
          onChange={(e) => {
            setHtml(e.target.value);
            onChange(e.target.value);
          }}
          spellCheck={false}
        />
      )}
    </div>
  );
}

/** The writing screen: words on the left, publishing details on the right. */
function Editor({
  a,
  onSend,
  onCancel,
}: {
  a?: Full;
  onSend: (f: Fields) => Promise<void>;
  onCancel: () => void;
}) {
  const [image, setImage] = useState(a?.image ?? "");
  const [content, setContent] = useState(a?.content ?? "");
  const [upload, setUpload] = useState("");
  async function pick(file?: File) {
    if (!file) return;
    setUpload("Uploading…");
    try {
      const r = await call<{ path: string }>("image", {
        data: await shrink(file),
      });
      setImage(r.path);
      setUpload("Image ready.");
    } catch (e) {
      setUpload(message(e));
    }
  }
  return (
    <>
      <header className="head">
        <div>
          <button type="button" className="back" onClick={onCancel}>
            ‹ All articles
          </button>
          <h1>{a ? "Edit article" : "New article"}</h1>
        </div>
        {a && (
          <a
            className="btn btn--line"
            href={`/articles/${a.id}`}
            target="_blank"
            rel="noopener"
          >
            View on website ↗
          </a>
        )}
      </header>
      <Form
        className="write"
        button={a ? "Save changes" : "Publish article"}
        wide
        onSend={(f) => onSend({ ...f, image, content })}
        extra={
          <button
            className="btn btn--ghost btn--wide"
            type="button"
            onClick={onCancel}
          >
            Cancel
          </button>
        }
      >
        <div className="write__main">
          <label className="field">
            <span className="field__l">Title</span>
            <input
              className="title-in"
              name="title"
              defaultValue={a?.title}
              maxLength={300}
              autoFocus
              placeholder="Article title"
            />
          </label>
          <Field
            label="Summary"
            hint="Shown on the article cards and in Google. Two or three sentences."
          >
            <textarea
              name="excerpt"
              defaultValue={a?.excerpt}
              maxLength={600}
              rows={3}
            />
          </Field>
          <Body initial={a?.content ?? ""} onChange={setContent} />
        </div>
        <aside className="write__side">
          <div className="panel">
            <p className="mono">Publish</p>
            <Field label="Date">
              <input
                name="date"
                type="date"
                defaultValue={a?.date ?? todayIndia()}
              />
            </Field>
            <Field label="Author">
              <input
                name="author"
                defaultValue={a?.author ?? "Kedar Oak"}
                maxLength={100}
              />
            </Field>
          </div>
          <div className="panel">
            <p className="mono">Image</p>
            {image ? (
              <img className="pic" src={src(image)} alt="Chosen image" />
            ) : (
              <div className="pic pic--none">No image yet</div>
            )}
            <label className="btn btn--line btn--wide file">
              {image ? "Replace image" : "Upload image"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void pick(e.target.files?.[0])}
              />
            </label>
            <p className="hint" role="status">
              {upload || "The newspaper page or a photo. JPEG, PNG or WebP."}
            </p>
            {image && (
              <button
                type="button"
                className="link"
                onClick={() => setImage("")}
              >
                Remove image
              </button>
            )}
          </div>
        </aside>
      </Form>
    </>
  );
}

export default function AdminPanel() {
  const [st, setSt] = useState<Status | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [fatal, setFatal] = useState("");
  const [toast, setToast] = useState<{
    text: string;
    undo?: () => void;
  } | null>(null);
  const [view, setView] = useState<View>("articles");
  const [editing, setEditing] = useState<Full | null>(null);
  const [writing, setWriting] = useState(0); // 0 = closed, otherwise a fresh key
  const [find, setFind] = useState("");
  const [health, setHealth] = useState("");
  const [doomed, setDoomed] = useState<Item | null>(null);
  const [gone, setGone] = useState<Message | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    dialog2 = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (doomed) dialog.current?.showModal();
  }, [doomed]);
  useEffect(() => {
    if (gone) dialog2.current?.showModal();
  }, [gone]);

  const start = useCallback(async () => {
    try {
      const s = await call<Status>("status");
      setSt(s);
      setFatal("");
      setData(s.stage === "in" ? await call<Data>("all") : null);
    } catch (e) {
      setFatal(message(e));
    }
  }, []);
  useEffect(() => {
    void start();
  }, [start]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 12000 : 4500);
    return () => clearTimeout(t);
  }, [toast]);

  /** A change, then the lists as the server now has them. */
  const act = async (
    action: string,
    body: Fields,
    text = "",
    undo?: () => void,
  ) => {
    try {
      await call(action, body);
    } catch (e) {
      if ((e as { status?: number }).status === 401) await start();
      throw e;
    }
    setData(await call<Data>("all"));
    if (text) setToast({ text, undo });
  };
  const tap =
    (action: string, body: Fields, text = "", undo?: () => void) =>
    () => {
      act(action, body, text, undo).catch((e: unknown) =>
        setToast({ text: message(e) }),
      );
    };
  const gate =
    (action: string, done = "") =>
    async (f: Fields) => {
      await call(action, f);
      await start();
      if (done) setToast({ text: done });
    };
  const open = (id: string) => {
    call<{ article: Full }>("get", { id }).then(
      (r) => {
        setEditing(r.article);
        setWriting(0);
        scrollTo({ top: 0 });
      },
      (e: unknown) => setToast({ text: message(e) }),
    );
  };
  const go = (v: View) => {
    setView(v);
    setEditing(null);
    setWriting(0);
    scrollTo({ top: 0 });
  };

  const note = (
    <div className="toast" role="status" aria-live="polite">
      {toast && (
        <>
          <span>{toast.text}</span>
          {toast.undo && (
            <button type="button" onClick={toast.undo}>
              Undo
            </button>
          )}
        </>
      )}
    </div>
  );
  if (fatal)
    return (
      <main className="wait">
        <p className="mono">Admin</p>
        <p>{fatal}</p>
      </main>
    );
  if (!st || (st.stage === "in" && !data))
    return (
      <main className="wait">
        <p className="mono">Loading</p>
      </main>
    );

  if (st.stage === "setup")
    return (
      <>
        <Gate
          step="Setup"
          title="Create the login"
          hint="This screen works once. The setup code is in the server settings."
        >
          <Form
            key="setup"
            className="stack"
            button="Create login"
            wide
            onSend={gate(
              "setup",
              "Login created. Now remove SETUP_CODE on the server.",
            )}
          >
            <Field label="Setup code">
              <input name="code" type="password" autoComplete="off" autoFocus />
            </Field>
            <Field label="User name">
              <input name="username" autoComplete="username" maxLength={40} />
            </Field>
            <Field label="Password" hint="At least 12 characters.">
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                maxLength={128}
              />
            </Field>
            <Field
              label="4-digit PIN"
              hint="Asked for before the password. Avoid 1234 or 0000."
            >
              <Pin />
            </Field>
          </Form>
        </Gate>
        {note}
      </>
    );
  if (st.stage === "pin")
    return (
      <>
        <Gate
          step="01 / 02"
          title="Enter your PIN"
          hint="Five tries, then a 15 minute wait."
        >
          <Form
            key="pin"
            className="stack"
            button="Continue"
            wide
            onSend={gate("pin")}
          >
            <Field label="4-digit PIN">
              <Pin focus />
            </Field>
          </Form>
        </Gate>
        {note}
      </>
    );
  if (st.stage === "login")
    return (
      <>
        <Gate
          step="02 / 02"
          title="Sign in"
          hint="Your user name and password."
        >
          <Form
            key="login"
            className="stack"
            button="Sign in"
            wide
            onSend={gate("login")}
          >
            <Field label="User name">
              <input name="username" autoComplete="username" autoFocus />
            </Field>
            <Field label="Password">
              <input
                name="password"
                type="password"
                autoComplete="current-password"
              />
            </Field>
          </Form>
        </Gate>
        {note}
      </>
    );

  const d = data!,
    fresh = d.messages.filter((x) => !x.done).length;
  const shown = find
    ? d.live.filter((a) =>
        (a.title + " " + a.excerpt).toLowerCase().includes(find.toLowerCase()),
      )
    : d.live;
  const NAV: { v: View; label: string; count?: number; badge?: boolean }[] = [
    { v: "articles", label: "Articles", count: d.live.length },
    { v: "messages", label: "Messages", count: fresh, badge: fresh > 0 },
    { v: "deleted", label: "Deleted", count: d.deleted.length },
    { v: "settings", label: "Settings" },
  ];

  let page: ReactNode;
  if (editing)
    page = (
      <Editor
        key={editing.id}
        a={editing}
        onCancel={() => setEditing(null)}
        onSend={async (f) => {
          await act(
            "update",
            { ...f, id: editing.id },
            "Changes saved. The website shows them now.",
          );
          setEditing(null);
        }}
      />
    );
  else if (writing)
    page = (
      <Editor
        key={writing}
        onCancel={() => setWriting(0)}
        onSend={async (f) => {
          await act("add", f, "Article published.");
          setWriting(0);
        }}
      />
    );
  else if (view === "articles")
    page = (
      <>
        <header className="head">
          <div>
            <p className="mono">01 / Articles</p>
            <h1>Articles</h1>
          </div>
          <button
            className="btn"
            type="button"
            onClick={() => setWriting(Date.now())}
          >
            + New article
          </button>
        </header>
        <dl className="stats">
          <div>
            <dt>On the website</dt>
            <dd>{d.live.length}</dd>
          </div>
          <div>
            <dt>Latest</dt>
            <dd className="sm">{d.live[0] ? day(d.live[0].date) : "–"}</dd>
          </div>
          <div>
            <dt>New messages</dt>
            <dd>{fresh}</dd>
          </div>
        </dl>
        <div className="tools">
          <label className="search">
            <span className="sr">Search articles</span>
            <input
              type="search"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder="Search by title or summary"
            />
          </label>
          <p className="mono">{shown.length} shown</p>
        </div>
        {shown.length === 0 ? (
          <p className="empty">
            {find
              ? "No article matches that search."
              : "No articles yet. Write the first one."}
          </p>
        ) : (
          <ul className="rows">
            {shown.map((a) => (
              <li key={a.id}>
                {a.image ? (
                  <img
                    className="thumb"
                    src={src(a.image)}
                    alt=""
                    width={120}
                    height={90}
                    loading="lazy"
                  />
                ) : (
                  <div className="thumb thumb--none" aria-hidden="true">
                    KO
                  </div>
                )}
                <div className="rows__text">
                  <p className="mono">
                    {day(a.date)} · {a.author}
                  </p>
                  <h3>{a.title}</h3>
                  <p className="rows__ex">{a.excerpt}</p>
                </div>
                <div className="rows__act">
                  <a
                    className="act"
                    href={`/articles/${a.id}`}
                    target="_blank"
                    rel="noopener"
                    aria-label={`View on the website: ${a.title}`}
                  >
                    View
                  </a>
                  <button
                    className="act"
                    type="button"
                    aria-label={`Edit: ${a.title}`}
                    onClick={() => open(a.id)}
                  >
                    Edit
                  </button>
                  <button
                    className="act act--warn"
                    type="button"
                    aria-label={`Delete: ${a.title}`}
                    onClick={() => setDoomed(a)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  else if (view === "messages")
    page = (
      <>
        <header className="head">
          <div>
            <p className="mono">02 / Messages</p>
            <h1>Messages</h1>
          </div>
          <p className="mono">
            {fresh} new · {d.messages.length} in all
          </p>
        </header>
        {d.messages.length === 0 ? (
          <p className="empty">
            No messages yet. Messages from the contact form appear here.
          </p>
        ) : (
          <ul className="msgs">
            {d.messages.map((x) => (
              <li key={x.id} className={x.done ? "msg msg--done" : "msg"}>
                <div className="msg__top">
                  <h3>
                    {x.name}
                    {!x.done && <span className="tag">New</span>}
                  </h3>
                  <p className="mono">{day(x.at)}</p>
                </div>
                <p className="msg__who">
                  <a href={`mailto:${x.email}`}>{x.email}</a>
                  {x.phone && (
                    <>
                      {" "}
                      · <a href={`tel:${x.phone}`}>{x.phone}</a>
                    </>
                  )}
                </p>
                <p className="msg__text">{x.message}</p>
                <div className="row">
                  <a className="act" href={`mailto:${x.email}`}>
                    Reply by email
                  </a>
                  <button
                    className="act"
                    type="button"
                    aria-label={`${x.done ? "Mark as new" : "Mark as done"}: ${x.name}`}
                    onClick={tap("message-done", { id: x.id, done: !x.done })}
                  >
                    {x.done ? "Mark as new" : "Mark as done"}
                  </button>
                  <button
                    className="act act--warn"
                    type="button"
                    aria-label={`Delete message: ${x.name}`}
                    onClick={() => setGone(x)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  else if (view === "deleted")
    page = (
      <>
        <header className="head">
          <div>
            <p className="mono">03 / Deleted</p>
            <h1>Deleted articles</h1>
          </div>
        </header>
        <p className="hint">
          Deleted articles are off the website but kept here. Bring one back at
          any time.
        </p>
        {d.deleted.length === 0 ? (
          <p className="empty">Nothing deleted.</p>
        ) : (
          <ul className="plain">
            {d.deleted.map((a) => (
              <li key={a.id}>
                <span>{a.title}</span>
                <button
                  className="act"
                  type="button"
                  onClick={tap(
                    "restore",
                    { id: a.id },
                    "Article is back on the website.",
                  )}
                >
                  Bring back
                </button>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  else
    page = (
      <>
        <header className="head">
          <div>
            <p className="mono">04 / Settings</p>
            <h1>Settings</h1>
          </div>
        </header>
        <div className="grid2">
          <section className="panel">
            <h2>Password and PIN</h2>
            <p className="hint">Saving signs out every other device.</p>
            <Form
              key={"c" + d.log.length}
              className="stack"
              button="Save"
              onSend={async (f) => {
                await act(
                  "credentials",
                  f,
                  "Saved. Other devices are signed out.",
                );
              }}
            >
              <Field label="Current password">
                <input
                  name="current"
                  type="password"
                  autoComplete="current-password"
                />
              </Field>
              <Field label="New password" hint="Leave empty to keep it.">
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  maxLength={128}
                />
              </Field>
              <Field label="New PIN" hint="Leave empty to keep it.">
                <Pin />
              </Field>
            </Form>
          </section>
          <section className="panel">
            <h2>Backup and server</h2>
            <p className="hint">
              The backup is every article as one JSON file.
            </p>
            <div className="row">
              <a className="btn btn--line" href="/api/admin/export">
                Download backup
              </a>
              <button
                className="btn btn--line"
                type="button"
                onClick={() => {
                  call<Fields>("health").then(
                    (h) =>
                      setHealth(
                        Object.entries(h)
                          .filter(([k]) => k !== "csrf")
                          .map(([k, x]) => `${k}: ${String(x)}`)
                          .join(" · "),
                      ),
                    (e: unknown) => setHealth(message(e)),
                  );
                }}
              >
                Check server
              </button>
            </div>
            {health && <p className="mono out">{health}</p>}
            <h2 className="mt">Recent changes</h2>
            <ul className="log">
              {d.log.map((l, k) => (
                <li key={k}>
                  <span>
                    {l.action} {l.article}
                  </span>
                  <span className="mono">{l.at} UTC</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </>
    );

  return (
    <div className="shell">
      <aside className="side">
        <a className="side__brand" href="/">
          Kedar Oak <span>/admin</span>
        </a>
        <nav aria-label="Admin">
          <ul>
            {NAV.map((n, i) => (
              <li key={n.v}>
                <button
                  type="button"
                  aria-current={
                    view === n.v && !editing && !writing ? "page" : undefined
                  }
                  onClick={() => go(n.v)}
                >
                  <span className="side__n">{pad(i + 1)}</span>
                  <span className="side__l">{n.label}</span>
                  {n.count !== undefined && (
                    <span
                      className={n.badge ? "side__c side__c--new" : "side__c"}
                    >
                      {n.count}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="side__foot">
          <a href="/" target="_blank" rel="noopener">
            View website ↗
          </a>
          <p className="mono">Signed in as {st.user}</p>
          <button
            type="button"
            className="btn btn--line btn--wide"
            onClick={() => {
              call("logout", {})
                .catch(() => {})
                .finally(() => void start());
            }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">{page}</main>

      {gone && (
        <dialog ref={dialog2} onClose={() => setGone(null)}>
          <p className="mono">Delete message</p>
          <h2>Delete this message?</h2>
          <p className="hint">From {gone.name}. This cannot be undone.</p>
          <div className="row">
            <button
              className="btn btn--warn"
              type="button"
              onClick={() => {
                const id = gone.id;
                setGone(null);
                tap("message-delete", { id }, "Message deleted.")();
              }}
            >
              Delete
            </button>
            <button
              className="btn btn--ghost"
              type="button"
              onClick={() => setGone(null)}
            >
              Keep it
            </button>
          </div>
        </dialog>
      )}
      {doomed && (
        <dialog ref={dialog} onClose={() => setDoomed(null)}>
          <p className="mono">Delete article</p>
          <h2>Delete “{doomed.title}”?</h2>
          <p className="hint">
            It leaves the website. You can bring it back from Deleted.
          </p>
          <div className="row">
            <button
              className="btn btn--warn"
              type="button"
              onClick={() => {
                const id = doomed.id;
                setDoomed(null);
                tap(
                  "delete",
                  { id },
                  "Article deleted.",
                  tap("restore", { id }, "Article is back on the website."),
                )();
              }}
            >
              Delete
            </button>
            <button
              className="btn btn--ghost"
              type="button"
              onClick={() => setDoomed(null)}
            >
              Keep it
            </button>
          </div>
        </dialog>
      )}
      {note}
    </div>
  );
}
