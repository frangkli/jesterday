import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { LinkCard } from "#/features/feed/post.tsx";
import { linkQuery } from "#/lib/queries.ts";
import { SmallCloseIcon } from "#/ui/icons.tsx";

/** After this long without typing, an address is finished and worth looking at. */
const REST_MS = 500;

/** What the last link in the text will look like. Closing it means no preview at all. */
export function LinkPreview({ url, onClose }: { url: string; onClose: () => void }) {
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSettled(url), REST_MS);
    return () => clearTimeout(timer);
  }, [url]);
  const { data: link } = useQuery({ ...linkQuery(url), enabled: settled === url });
  if (!link) return null;
  return (
    <div className="relative [&>a]:mb-0 [&>a]:pr-7">
      <LinkCard link={link} />
      <button
        type="button"
        aria-label="Remove the preview"
        onClick={onClose}
        className="press hit absolute! top-4 right-1.5 flex size-6 items-center justify-center rounded-md text-ink-3 hover:bg-fill hover:text-ink"
      >
        <SmallCloseIcon />
      </button>
    </div>
  );
}
