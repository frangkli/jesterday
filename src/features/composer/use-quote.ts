import { useQueryClient } from "@tanstack/react-query";
import { type ClipboardEvent, useState } from "react";

import { findQuotable } from "#/state/account-drafts.ts";
import { type DraftPart, readDraft, updateDraft, updatePart } from "#/state/draft.ts";

/** The post that an address of ours is about, also when it goes on to one of its photos. */
function postAt(address: string) {
  if (!URL.canParse(address)) return undefined;
  const { origin, pathname } = new URL(address);
  if (origin !== location.origin) return undefined;
  return /^\/\w+\/post\/([0-9a-z]{16})(?:\/|$)/.exec(pathname)?.[1];
}

/** Pasting the address of a post quotes it. Taking that quote out leaves the address, as pasted. */
export function useQuote(part: DraftPart) {
  const client = useQueryClient();
  const [pasted, setPasted] = useState("");

  const onPaste = async ({ clipboardData }: ClipboardEvent) => {
    const address = clipboardData.getData("text/plain").trim();
    const id = postAt(address);
    if (!id || readDraft().quote) return;
    // The address is in the text once this event is over, and the post may be known already.
    const over = new Promise((resolve) => setTimeout(resolve));
    const [quote] = await Promise.all([findQuotable(client, id), over]);
    // Someone may have gone on writing, or taken it out again.
    const { quote: other, parts } = readDraft();
    const { text } = parts.find(({ key }) => key === part.key) ?? {};
    if (!quote || other || !text?.includes(address)) return;
    updatePart(part.key, { text: text.replace(address, "") });
    updateDraft({ quote });
    setPasted(address);
  };

  const remove = () => {
    if (postAt(pasted) === readDraft().quote?.id)
      updatePart(part.key, { text: `${part.text.trimEnd()} ${pasted}`.trim() });
    updateDraft({ quote: null });
  };

  return { onPaste, remove };
}
