import { infiniteQueryOptions } from "@tanstack/react-query";

/** One file of a GIF, in one of the forms and sizes KLIPY has it in. */
interface GifFile {
  url: string;
  width: number;
  height: number;
}
type Forms = Partial<Record<"mp4" | "jpg" | "webp", GifFile>>;

interface KlipyAnswer {
  data?: {
    data: {
      slug: string;
      title: string;
      file?: Partial<Record<"hd" | "md" | "sm" | "xs", Forms>>;
    }[];
    current_page: number;
    has_next: boolean;
  };
}

export interface Gif {
  id: string;
  title: string;
  /** Small and silent, for the list. */
  preview: GifFile;
  film: GifFile;
  /** Its first picture. */
  still: string | null;
}

const API = "https://api.klipy.com/api/v1";
const PER_PAGE = 24;

async function loadGifs(key: string, q: string, page: number, signal: AbortSignal) {
  const url = new URL(`${API}/${key}/gifs/${q ? "search" : "trending"}`);
  url.search = new URLSearchParams({
    ...(q && { q }),
    page: String(page),
    per_page: String(PER_PAGE),
    content_filter: "medium",
    format_filter: "mp4,jpg,webp",
  }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`KLIPY answered ${response.status}`);
  const { data }: KlipyAnswer = await response.json();
  if (!data) throw new Error("KLIPY had no answer");
  const gifs = data.data.flatMap(({ slug, title, file = {} }): Gif[] => {
    const film = file.md?.mp4 ?? file.hd?.mp4;
    const preview = file.sm?.mp4 ?? file.xs?.mp4 ?? film;
    const still = file.md?.jpg?.url ?? file.sm?.jpg?.url ?? null;
    return film && preview ? [{ id: slug, title, preview, film, still }] : [];
  });
  return { gifs, next: data.has_next ? data.current_page + 1 : undefined };
}

/**
 * The browser asks KLIPY itself, because its rules allow nobody in between. The key is public. What
 * comes back is shown as it is and in that order, which is another rule.
 */
export const gifsQuery = (key: string, q: string) =>
  infiniteQueryOptions({
    queryKey: ["klipy", q],
    queryFn: ({ pageParam, signal }) => loadGifs(key, q, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: ({ next }) => next,
    staleTime: 10 * 60_000,
  });

/** They want to know which one was picked. It makes no difference to the post. */
export function reportPick(key: string, { id }: Gif, q: string) {
  fetch(`${API}/${key}/gifs/share/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ q }),
    keepalive: true,
  }).catch(() => {});
}
