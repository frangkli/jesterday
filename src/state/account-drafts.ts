import { type QueryClient, useQueryClient } from "@tanstack/react-query";

import { api } from "#/lib/api.ts";
import { isGone } from "#/lib/cache.ts";
import { settled } from "#/lib/media/uploads.ts";
import { draftsQuery, postQuery } from "#/lib/queries.ts";
import { explain, isFinal } from "#/lib/query-client.ts";
import { toast } from "#/lib/toast.ts";
import type { Draft as AccountDraft } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import {
  bringBackDraft,
  type Draft,
  forgetDraft,
  fromAccount,
  keepDraftAgain,
  type KeptDraft,
  keptBy,
  leftBehind,
  openDraft,
  readSentOff,
  sendOff,
  toDraftBody,
} from "./draft.ts";

const unsavedIn = ({ parts }: Draft) =>
  parts.flatMap(({ media }) => media.filter(({ saved }) => !saved).map(({ key }) => key));

/** Waits for the uploads of a draft. Whichever failed is still without a file on the server. */
export const uploadsOf = (draft: Draft) => settled(unsavedIn(draft));
export const hasAllFiles = (draft: Draft) => unsavedIn(draft).length === 0;

/** Returns whether it is still the same draft: another window or a phone may have gone on with it. */
async function toAccount(draft: Draft) {
  const { id, account } = draft;
  const theirs = account && (await api.drafts.list()).find((one) => one.id === id);
  const isSame = !account || theirs?.updatedAt === account.updatedAt;
  // If they did, both are worth keeping.
  await api.drafts.save({ id: isSame ? id : newId(), body: toDraftBody(draft) });
  return isSame;
}

/** For someone who is about to sign out, when nothing of theirs may stay on the device. */
export async function saveAllDrafts(personId: string) {
  for (const draft of keptBy(personId))
    try {
      await toAccount(draft);
    } catch (error) {
      // What the server refuses can't be kept. Without a connection nobody signs out either.
      if (!isFinal(error)) throw error;
    }
}

async function saveDraft(client: QueryClient, onView: () => void) {
  const draft = sendOff();
  const { id } = draft;
  const latest = () => readSentOff(id) ?? draft;
  try {
    await uploadsOf(draft);
    const isSame = await toAccount(latest());
    let words = "Saved to your drafts";
    if (!isSame) words = "That draft changed somewhere else, so this one is saved next to it";
    else if (!hasAllFiles(latest())) words = "Saved, without what didn’t upload";
    forgetDraft(id);
    void client.invalidateQueries({ queryKey: draftsQuery.queryKey });
    toast(words, { label: "View", onClick: onView });
  } catch (error) {
    bringBackDraft(latest());
    toast(
      explain(error, "The draft didn’t get saved. It’s still on this device."),
      undefined,
      "note",
    );
  }
}

/** Puts what is being written with the drafts of the account. */
export function useSaveDraft() {
  const client = useQueryClient();
  return (onView: () => void) => void saveDraft(client, onView);
}

/** Drafts that are only on this device, because a tab was closed or another draft came first. */
export const onDeviceQuery = {
  queryKey: ["drafts on this device"],
  queryFn: leftBehind,
  networkMode: "always",
  staleTime: 0,
} as const;

export function useDeleteDeviceDraft() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: onDeviceQuery.queryKey });
  return (kept: KeptDraft) => {
    forgetDraft(kept.draft.id);
    void refresh();
    const undo = () => {
      keepDraftAgain(kept);
      void refresh();
    };
    toast("Draft deleted", { label: "Undo", onClick: undo });
  };
}

/** A post to quote. Null when it is gone, or not out yet. */
export async function findQuotable(client: QueryClient, id: string) {
  const found = await client.fetchQuery(postQuery(id)).catch(() => null);
  return found && !isGone(found.post) && found.post.publishedAt ? found.post : null;
}

/** Goes on with one from the account, with the post it quotes if that is still there. */
export function useOpenAccountDraft() {
  const client = useQueryClient();
  return async (draft: AccountDraft) => {
    const { quoteId } = draft.body;
    const quote = quoteId ? await findQuotable(client, quoteId) : null;
    if (quoteId && !quote) toast("The post you were quoting is gone", undefined, "note");
    openDraft(fromAccount(draft, quote));
  };
}

export function useDeleteAccountDraft() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: draftsQuery.queryKey });
  return async (draft: AccountDraft) => {
    const { id, body } = draft;
    client.setQueryData(draftsQuery.queryKey, (drafts) => drafts?.filter((one) => one.id !== id));
    const undo = async () => {
      try {
        await api.drafts.save({ id, body });
        await refresh();
      } catch (error) {
        const again = { label: "Try again", onClick: () => void undo() };
        toast(explain(error, "The draft didn’t come back."), again, "note");
      }
    };
    try {
      await api.drafts.remove({ id });
      toast("Draft deleted", { label: "Undo", onClick: () => void undo() });
    } catch (error) {
      // The list puts them in order.
      client.setQueryData(draftsQuery.queryKey, (drafts) => drafts && [...drafts, draft]);
      toast(explain(error, "The draft is still there."), undefined, "note");
      await refresh();
    }
  };
}
