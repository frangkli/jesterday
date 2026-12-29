import { useRef, useState } from "react";

import { toast } from "#/lib/toast.ts";
import {
  type DraftPart,
  isEmptyDraft,
  isEmptyPart,
  newPart,
  readDraft,
  updateDraft,
} from "#/state/draft.ts";

interface PartsOptions {
  /** The last part gets the keyboard at first. */
  autoFocus: boolean;
  focus: (key: string) => void;
}

/** Which part is being written, and what comes and goes among them. */
export function useParts(parts: DraftPart[], { autoFocus, focus }: PartsOptions) {
  const [activeKey, setActiveKey] = useState("");
  /** The part that takes the keyboard as it comes. */
  const [focusKey, setFocusKey] = useState(autoFocus ? parts.at(-1)?.key : undefined);
  /** Parts that were taken out and may come back, each with its place at that moment. */
  const taken = useRef<{ part: DraftPart; index: number }[]>([]);
  const part = parts.find(({ key }) => key === activeKey) ?? parts.at(-1)!;

  const addPart = () => {
    const added = newPart();
    updateDraft({ parts: parts.toSpliced(parts.indexOf(part) + 1, 0, added) });
    setFocusKey(added.key);
    setActiveKey(added.key);
  };

  const bringBack = (one: (typeof taken.current)[number]) => {
    // The places of those that went after it were counted without it.
    const [, ...later] = taken.current.splice(taken.current.indexOf(one));
    for (const other of later)
      if (other.index < one.index) one.index -= 1;
      else other.index += 1;
    taken.current.push(...later);
    const now = readDraft();
    // Alone when the others were posted meanwhile.
    updateDraft({
      parts: isEmptyDraft(now) ? [one.part] : now.parts.toSpliced(one.index, 0, one.part),
    });
  };

  const removePart = (key: string) => {
    const index = parts.findIndex((one) => one.key === key);
    const removed = parts[index];
    const next = parts[index - 1] ?? parts[index + 1];
    if (!removed || !next) return;
    updateDraft({ parts: parts.toSpliced(index, 1) });
    setActiveKey(next.key);
    focus(next.key);
    if (isEmptyPart(removed)) return;
    const one = { part: removed, index };
    taken.current.push(one);
    toast("Part removed", { label: "Undo", onClick: () => bringBack(one) });
  };

  return { part, enterPart: setActiveKey, focusKey, addPart, removePart };
}
