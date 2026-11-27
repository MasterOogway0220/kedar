// Articles for the public pages: from the database when it is connected, otherwise the copy of the old site's list.
import sanitize from "sanitize-html";
import seed from "../data/articles.json" with { type: "json" };
import type { Db } from "./admin";

export interface Article {
  id: string;
  title: string;
  author: string;
  image: string;
  excerpt: string;
  content: string;
  date: string;
}

/** The only HTML an article may hold. Runs on save and again before showing, so old content is covered too. */
export const clean = (html: string): string =>
  sanitize(html.replace(/&nbsp;| /g, " "), {
    // pasted text often joins every word with a no-break space, so lines never wrap
    allowedTags: [
      "h2",
      "h3",
      "h4",
      "p",
      "br",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "a",
      "ul",
      "ol",
      "li",
      "blockquote",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
    ],
    allowedAttributes: { a: ["href", "rel", "target"] }, // rel and target are always set below
    allowedSchemes: ["https", "http", "mailto", "tel"],
    transformTags: {
      h1: "h2",
      a: (_t, attrs) => ({
        tagName: "a",
        attribs: { ...attrs, rel: "noopener nofollow", target: "_blank" },
      }),
    },
    nonTextTags: ["style", "script", "textarea", "option", "noscript"],
  });

const fromSeed = (): Article[] =>
  [...seed.blogs].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      Number(b.id.slice(4)) - Number(a.id.slice(4)),
  );

/** An image path is either a file of the old site or an uploaded image served from the database. */
export const imageUrl = (p: string): string =>
  p.startsWith("/") ? p : "/" + p;

/** The database is the source; if it cannot answer, the built-in copy keeps the pages up. */
async function orSeed<T>(
  what: string,
  fromDb: () => Promise<T>,
  fallback: () => T,
): Promise<T> {
  try {
    return await fromDb();
  } catch (e) {
    console.error(
      `articles: database unavailable for ${what}, showing the built-in copy`,
      (e as { code?: string }).code ?? (e as Error).name,
    ); // never the message: it can hold connection details
    return fallback();
  }
}

export async function listArticles(
  db: Db | null,
): Promise<Omit<Article, "content">[]> {
  const seedList = () => fromSeed().map(({ content: _c, ...a }) => a);
  if (!db) return seedList();
  return orSeed(
    "the list",
    () =>
      db.q<Omit<Article, "content">>(
        "SELECT id, title, author, image, excerpt, DATE_FORMAT(date, '%Y-%m-%d') AS date FROM articles WHERE deleted_at IS NULL ORDER BY date DESC, num DESC",
      ),
    seedList,
  );
}

export async function getArticle(
  db: Db | null,
  id: string,
): Promise<Article | undefined> {
  if (!/^[\w-]{1,24}$/.test(id)) return undefined;
  const seedOne = () => fromSeed().find((x) => x.id === id);
  const a = db
    ? await orSeed(
        "an article",
        async () =>
          (
            await db.q<Article>(
              "SELECT id, title, author, image, excerpt, content, DATE_FORMAT(date, '%Y-%m-%d') AS date FROM articles WHERE id = ? AND deleted_at IS NULL",
              [id],
            )
          )[0],
        seedOne,
      )
    : seedOne();
  return a && { ...a, content: clean(a.content) };
}

export const day = (d: string): string =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
