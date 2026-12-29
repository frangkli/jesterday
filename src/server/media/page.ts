import { Parser } from "htmlparser2";

import { oneLine } from "../text.ts";
import { getPublic, type Internet, type PublicAnswer, publicUrl, readUpTo } from "./public.ts";

const PAGE_TIME = 6_000;
/** Some large sites put a lot of script before the lines we need. */
const PAGE_BYTES = 1_000_000;
/** As in browsers. Without an end, a page of nothing but open tags keeps the whole server busy. */
const DEEPEST = 512;

export interface Page {
  /** Where we ended up after redirects. What the page itself claims is not to be trusted. */
  url: URL;
  title: string;
  description: string;
  image: URL | null;
}

/** What a page says about itself for others to show. Null when that is not enough for a card. */
export async function readPage(address: string, via?: Internet): Promise<Page | null> {
  const answer = await getPublic(address, {
    accept: "text/html,application/xhtml+xml",
    signal: AbortSignal.timeout(via?.patience ?? PAGE_TIME),
    ...(via ? { via } : {}),
  });
  if (!answer) return null;
  const type = answer.response.headers["content-type"] ?? "";
  if (!/^\s*(text\/html|application\/xhtml\+xml)\b/i.test(type)) {
    answer.response.destroy();
    return null;
  }
  return parsePage(await readText(answer, type), answer.url);
}

async function readText(answer: PublicAnswer, type: string) {
  const bytes = await readUpTo(answer, PAGE_BYTES, /<\/head\s*>/i);
  const charset = /charset\s*=[\s"']*([\w-]+)/i;
  const inPage = charset.exec(bytes.toString("latin1", 0, 2048));
  const name = (charset.exec(type) ?? inPage)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(name).decode(bytes);
  } catch {
    // A charset nobody knows.
    return new TextDecoder().decode(bytes);
  }
}

export function parsePage(html: string, url: URL): Page | null {
  const meta = new Map<string, string>();
  const open: string[] = [];
  let title = "";
  let base = url.href;
  const parser = new Parser({
    onopentag(tag, { property, name, content, href }) {
      if (open.push(tag) > DEEPEST) throw new Error("This page is nested too deep");
      const key = (property ?? name ?? "").trim().toLowerCase();
      // The first one counts, also when a page lists several pictures.
      if (tag === "meta" && content && !meta.has(key)) meta.set(key, oneLine(content));
      if (tag === "base" && href) base = URL.parse(href, url.href)?.href ?? base;
    },
    ontext(text) {
      // Icons have titles too, and those are not the page's.
      if (open.at(-1) === "title" && !open.includes("svg") && title.length < 1000) title += text;
    },
    onclosetag() {
      open.pop();
    },
  });
  parser.end(html);

  const first = (...keys: string[]) => keys.map((key) => meta.get(key)).find(Boolean) ?? "";
  const shownTitle = first("og:title", "twitter:title") || oneLine(title);
  const description = first("og:description", "twitter:description", "description");
  const picture = first("og:image:secure_url", "og:image:url", "og:image", "twitter:image");
  const image = picture ? publicUrl(picture, base) : null;
  // A title alone is usually a sign-in page or "Loading…". The plain link says more.
  if (!shownTitle || (!image && !description)) return null;
  return { url, title: cut(shownTitle, 200), description: cut(description, 300), image };
}

function cut(text: string, max: number) {
  const letters = Array.from(text);
  return letters.length > max
    ? `${letters
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`
    : text;
}
