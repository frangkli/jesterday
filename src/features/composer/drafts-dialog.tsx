import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";

import { onDeviceQuery, useDeleteAccountDraft, useOpenAccountDraft } from "#/lib/drafts.ts";
import { settle } from "#/lib/motion.ts";
import { plural } from "#/lib/plural.ts";
import { draftsQuery } from "#/lib/queries.ts";
import type { DraftBody, Media } from "#/shared/contract.ts";
import { useCompose } from "#/state/compose.tsx";
import { forgetDraft, openDraft, toBody } from "#/state/draft.ts";
import { AutoHeight } from "#/ui/auto-height.tsx";
import { IconButton } from "#/ui/button.tsx";
import type { DialogHandle } from "#/ui/dialog-handle.ts";
import { Empty } from "#/ui/empty.tsx";
import { TrashIcon } from "#/ui/icons.tsx";
import { SharedDialog } from "#/ui/shared-dialog.tsx";
import { Day } from "#/ui/time.tsx";
import { toast } from "#/ui/toast.ts";
import { Tooltip } from "#/ui/tooltip.tsx";

interface DraftsDialogProps {
  handle: DialogHandle<true>;
}

/** What was started and not posted. Pressing one goes on with it. */
export const DraftsDialog = ({ handle }: DraftsDialogProps) => (
  <SharedDialog handle={handle} title="Drafts" className="tablet:max-w-130">
    {(_, close) => <Drafts onClose={close} />}
  </SharedDialog>
);

interface Item {
  id: string;
  at: string;
  body: DraftBody;
  /** Not in the account yet. */
  isOnlyHere: boolean;
  open: () => Promise<void> | void;
  remove: () => Promise<void> | void;
}

function useItems(): Item[] | undefined {
  const { data: inAccount, isError } = useQuery(draftsQuery);
  const { data: onDevice, refetch } = useQuery(onDeviceQuery);
  const openAccountDraft = useOpenAccountDraft();
  const deleteAccountDraft = useDeleteAccountDraft();
  if (!onDevice || (!inAccount && !isError)) return undefined;
  const here = onDevice.map(({ at, draft }): Item => ({
    id: draft.id,
    at: new Date(at).toISOString(),
    body: toBody(draft),
    isOnlyHere: true,
    open: () => openDraft(draft),
    remove: async () => {
      forgetDraft(draft.id);
      await refetch();
      toast("Draft deleted");
    },
  }));
  const ids = new Set(here.map(({ id }) => id));
  const elsewhere = (inAccount ?? [])
    // What was changed here since comes before what the account has.
    .filter(({ id }) => !ids.has(id))
    .map((draft): Item => ({
      id: draft.id,
      at: draft.updatedAt,
      body: draft.body,
      isOnlyHere: false,
      open: () => openAccountDraft(draft),
      remove: () => deleteAccountDraft(draft),
    }));
  return [...here, ...elsewhere].toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function Drafts({ onClose }: { onClose: () => void }) {
  const items = useItems();
  const compose = useCompose();
  const open = async (item: Item) => {
    await item.open();
    onClose();
    if (!compose.isOpen) compose.open();
  };
  return (
    <div className="overflow-y-auto overscroll-contain">
      <AutoHeight>
        <div className="px-2.5 pb-3 max-tablet:px-1.5">
          {!items && <Waiting />}
          {items?.length === 0 && (
            <Empty title="No drafts">
              When you close a post before it’s finished, you can keep it here.
            </Empty>
          )}
          <AnimatePresence initial={false}>
            {items?.map((item) => (
              <m.div
                key={item.id}
                exit={{ height: 0, opacity: 0 }}
                transition={settle}
                className="overflow-y-clip"
              >
                <DraftRow
                  item={item}
                  onOpen={() => void open(item)}
                  onDelete={() => void item.remove()}
                />
              </m.div>
            ))}
          </AnimatePresence>
        </div>
      </AutoHeight>
    </div>
  );
}

const NAMES: Record<Media["kind"], [string, string?]> = {
  image: ["photo"],
  gif: ["GIF"],
  video: ["video"],
};

/** What there is besides the words, in words. */
function detailsOf({ parts, quoteId }: DraftBody) {
  const media = parts.flatMap((part) => part.media);
  const [first] = media;
  return [
    parts.length > 1 && plural(parts.length, "part"),
    first && plural(media.length, ...NAMES[first.kind]),
    parts.some(({ poll }) => poll) && "Poll",
    quoteId && "Quote",
  ].filter(Boolean);
}

interface DraftRowProps {
  item: Item;
  onOpen: () => void;
  onDelete: () => void;
}

function DraftRow({ item: { at, body, isOnlyHere }, onOpen, onDelete }: DraftRowProps) {
  const words = body.parts.find(({ text }) => text.trim())?.text.trim();
  const [photo] = body.parts.flatMap(({ media }) => media);
  const details = detailsOf(body);
  if (isOnlyHere) details.push("Only on this device");
  return (
    <div className="group/draft relative flex items-start gap-3 rounded-lg px-2.5 py-3 transition-colors duration-140 hover:bg-fill">
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 grow text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-focus"
      >
        <span dir="auto" className="line-clamp-2 text-15 wrap-anywhere">
          {words ?? <span className="text-ink-3">No words yet</span>}
        </span>
        {details.length > 0 && (
          <span className="mt-0.5 block text-13 text-ink-3">{details.join(" · ")}</span>
        )}
      </button>
      {photo && (
        <img
          src={photo.poster ?? photo.small}
          alt=""
          className="size-11 shrink-0 rounded-lg object-cover dark:brightness-92"
          style={{ backgroundColor: photo.color ?? undefined }}
        />
      )}
      <Right>
        <Day at={at} className="text-13 leading-5.5 text-ink-3" />
      </Right>
      <Tooltip label="Delete">
        <IconButton
          label="Delete this draft"
          onClick={onDelete}
          className="-mt-[7px] -mr-1.5 text-ink-3 hover:bg-liked-fill hover:text-liked"
        >
          <TrashIcon />
        </IconButton>
      </Tooltip>
    </div>
  );
}

const Right = ({ children }: { children: ReactNode }) => (
  <span className="min-w-12 shrink-0 text-right">{children}</span>
);

const Waiting = () => (
  <div role="status" aria-label="Loading drafts">
    {[84, 62, 48].map((width) => (
      <span key={width} className="flex h-17 items-center px-2.5">
        <span className="skeleton h-2.5 rounded-full" style={{ width: `${width}%` }} />
      </span>
    ))}
  </div>
);
