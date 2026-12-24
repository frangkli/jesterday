import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useState } from "react";

import { More, Pages } from "#/features/feed/feed.tsx";
import { api } from "#/lib/api.ts";
import { useMe } from "#/lib/me.ts";
import { type Gif, gifsQuery, reportPick } from "#/lib/media/gifs.ts";
import { explain } from "#/lib/query-client.ts";
import { newId } from "#/shared/id.ts";
import type { Attachment } from "#/state/draft.ts";
import type { DialogHandle } from "#/ui/dialog-handle.ts";
import { Empty } from "#/ui/empty.tsx";
import { SearchInput } from "#/ui/search-input.tsx";
import { SharedDialog } from "#/ui/shared-dialog.tsx";
import { toast } from "#/ui/toast.ts";

/** KLIPY counts how often it is asked, so it isn't asked for every letter. */
const REST_MS = 300;

interface GifDialogProps {
  handle: DialogHandle<true>;
  onPick: (gif: Attachment) => void;
}

export function GifDialog({ handle, onPick }: GifDialogProps) {
  const { klipyKey } = useMe().features;
  if (!klipyKey) return null;
  return (
    <SharedDialog handle={handle} title="GIF" className="tablet:max-w-130">
      {(_, close) => (
        <Picker
          klipyKey={klipyKey}
          onPick={(gif) => {
            onPick(gif);
            close();
          }}
        />
      )}
    </SharedDialog>
  );
}

interface PickerProps {
  klipyKey: string;
  onPick: (gif: Attachment) => void;
}

function Picker({ klipyKey, onPick }: PickerProps) {
  const [typed, setTyped] = useState("");
  const [words, setWords] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setWords(typed.trim()), REST_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  // The ones before stay until the next ones are here.
  const q = useDeferredValue(words);

  const pick = async (gif: Gif) => {
    const { film, still, title } = gif;
    try {
      const { url, width, height } = film;
      const saved = await api.media.gif({ url, still, width, height });
      reportPick(klipyKey, gif, q);
      onPick({ key: newId(), shown: saved, saved, alt: title });
    } catch (error) {
      toast(explain(error, "The GIF didn’t get added. Check your connection."), undefined, "note");
    }
  };

  return (
    <>
      <div className="shrink-0 px-5 pb-3 max-tablet:px-4">
        {/* The words in it are KLIPY's to choose. */}
        <SearchInput
          value={typed}
          onChange={setTyped}
          placeholder="Search KLIPY"
          aria-label="Search KLIPY"
        />
      </div>
      <div className="h-[min(460px,60dvh)] overflow-y-auto overscroll-contain px-5 pb-5 max-tablet:px-4">
        <Pages name={q} failed="The GIFs didn’t load" skeleton={<Skeleton />}>
          <Gifs klipyKey={klipyKey} q={q} onPick={(gif) => void pick(gif)} />
        </Pages>
      </div>
    </>
  );
}

const grid = "grid grid-cols-3 gap-1 max-tablet:grid-cols-2";
const cell = "relative aspect-square overflow-hidden rounded-lg bg-fill";

interface GifsProps {
  klipyKey: string;
  q: string;
  onPick: (gif: Gif) => void;
}

function Gifs({ klipyKey, q, onPick }: GifsProps) {
  const list = useSuspenseInfiniteQuery(gifsQuery(klipyKey, q));
  const gifs = list.data.pages.flatMap((page) => page.gifs);
  if (gifs.length === 0)
    return <Empty title={`No GIFs for “${q}”`}>Try another word, or a shorter one.</Empty>;
  return (
    <>
      <ul className={grid}>
        {gifs.map((gif) => (
          <li key={gif.id} className={cell}>
            <button
              type="button"
              aria-label={gif.title || "GIF"}
              onClick={() => onPick(gif)}
              className="press absolute inset-0 rounded-[inherit] focus-visible:-outline-offset-2"
            >
              <video
                src={gif.preview.url}
                autoPlay
                muted
                loop
                playsInline
                className="size-full rounded-[inherit] object-cover dark:brightness-92"
              />
            </button>
          </li>
        ))}
      </ul>
      <More query={list} skeleton={<Skeleton count={3} />} />
    </>
  );
}

const Skeleton = ({ count = 9 }: { count?: number }) => (
  <div role="status" aria-label="Loading GIFs" className={`${grid} mt-1 first:mt-0`}>
    {Array.from({ length: count }, (_, index) => (
      // oxlint-disable-next-line react/no-array-index-key -- identical placeholders
      <span key={index} className={`skeleton ${cell}`} />
    ))}
  </div>
);
