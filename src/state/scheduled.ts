import { type QueryClient, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { api } from "#/lib/api.ts";
import { isGone } from "#/lib/cache.ts";
import { usePendingChanges, useSend } from "#/lib/changes.ts";
import { readMe, useMe } from "#/lib/me.ts";
import { refreshOwn } from "#/lib/posts.ts";
import { linkQuery, scheduledQuery } from "#/lib/queries.ts";
import type { Person, ScheduledItem } from "#/shared/contract.ts";
import { isBlank } from "#/shared/text.ts";

import { type Draft, isEmptyPart, lastLink, toBody } from "./draft.ts";

const KEY = ["schedule"] as const;

/** The post as its author should see it now, before the server has it. */
function toItem(client: QueryClient, draft: Draft, dueAt: string, author: Person): ScheduledItem {
  const writtenAt = new Date().toISOString();
  const { quote } = draft;
  const { replyPolicy, sensitive, tagged, ...body } = toBody(draft);
  const parts = body.parts.map(({ text, media, poll, noLink }) => {
    const link = noLink || media.length > 0 ? null : lastLink(text);
    return {
      text,
      media,
      poll: poll && {
        options: poll.options.map((label) => ({ label, votes: 0 })),
        total: 0,
        minutes: poll.minutes,
        closesAt: null,
        closed: false,
        choice: null,
      },
      link: (link && client.getQueryData(linkQuery(link).queryKey)) || null,
    };
  });
  return {
    id: draft.id,
    what: "post",
    writtenAt,
    dueAt,
    post: {
      id: draft.id,
      author,
      kind: "post",
      parts,
      partCount: parts.length,
      writtenAt,
      dueAt,
      publishedAt: null,
      replyTo: null,
      replyPolicy,
      canReply: true,
      sensitive,
      tagged,
      counts: { replies: 0, reposts: 0, quotes: 0, likes: 0, saves: 0, views: 0 },
      mine: { liked: false, saved: false, repost: null, pinned: false, muted: false },
      quote,
    },
  };
}

/** The server kept what was sent under this name before, and it wasn't this. */
export class AlreadyPosted extends Error {
  override message =
    "This draft was already posted from another window. What you changed is still here.";
}

/** In the form in which the server keeps them. */
const wordsOf = (parts: { text: string }[]) =>
  parts.map(({ text }) => (isBlank(text) ? "" : text.normalize("NFC").trimEnd())).join("\n");

interface Outcome {
  onDone: () => void;
  onError: (error: Error) => void;
}

/** Schedules what is in a draft. It is among the others at once, see `useWaiting`. */
export function useSchedule() {
  const send = useSend();
  return (draft: Draft, due: Date, { onDone, onError }: Outcome) =>
    send((change, client) => {
      const author = readMe(client)?.person;
      if (!author) return;
      const dueAt = due.toISOString();
      const written = { ...draft, parts: draft.parts.filter((part) => !isEmptyPart(part)) };
      const { parts, quoteId, replyPolicy, sensitive, tagged } = toBody(written);
      change(toItem(client, written, dueAt, author), {
        mutationKey: KEY,
        // Without a connection it fails now, and not whenever there is one again.
        networkMode: "always",
        mutationFn: async () => {
          const saved = await api.posts.schedule({
            id: draft.id,
            parts: parts.map(({ text, media, poll, noLink }) => ({
              text,
              media: media.map(({ id, alt }) => ({ id, alt })),
              poll,
              noLink,
            })),
            dueAt,
            quoteId,
            replyPolicy,
            sensitive,
            tagged: tagged.map(({ id }) => id),
            draftId: draft.account && draft.id,
          });
          const isSame =
            "gone" in saved.post ||
            wordsOf(saved.post.parts) === wordsOf(parts.slice(0, saved.post.parts.length));
          if (!isSame) throw new AlreadyPosted();
          return saved;
        },
        onSuccess: (saved) => {
          client.setQueryData(scheduledQuery.queryKey, (items) => items && include(items, [saved]));
          void refreshOwn(client);
          onDone();
        },
        onError,
      });
    });
}

/** Soonest first, like the server's. */
function include(items: ScheduledItem[], more: ScheduledItem[]) {
  const known = new Set(items.map(({ id }) => id));
  const added = more.filter(({ id }) => !known.has(id));
  if (added.length === 0) return items;
  return [...items, ...added].toSorted((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

/** Everything that is waiting, with what is on its way to the server. The same array until it changes. */
export function useWaiting(items: ScheduledItem[]) {
  const sending = usePendingChanges<ScheduledItem>(KEY);
  return useMemo(() => include(items, sending), [items, sending]);
}

/** Not a repost of something that was deleted or can't be seen any more. */
export const isGoingOut = ({ post }: ScheduledItem) => !isGone(post);

/** For the number beside Scheduled. */
export function useWaitingCount() {
  const { person, scheduled } = useMe();
  // Watched here, so it is kept current on pages that don't show the list itself.
  const { data } = useQuery({ ...scheduledQuery, enabled: person !== null });
  const sending = usePendingChanges<ScheduledItem>(KEY);
  return data ? include(data, sending).filter(isGoingOut).length : scheduled + sending.length;
}
