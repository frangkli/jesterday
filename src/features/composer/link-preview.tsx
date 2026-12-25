import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { LinkCard } from "#/features/feed/post.tsx";
import { linkQuery } from "#/lib/queries.ts";

import { AttachedCard } from "./small.tsx";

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
    <AttachedCard label="Remove the preview" onRemove={onClose}>
      <LinkCard link={link} />
    </AttachedCard>
  );
}
