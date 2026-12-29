import { type QueryClient, useSuspenseQuery } from "@tanstack/react-query";

import type { PersonCard, Relation, ReportReason } from "#/shared/contract.ts";

import { api, orpc } from "./api.ts";
import { changePerson, closeRows, leaveOut, type PostRow, reopenRows } from "./cache.ts";
import { usePendingChanges, useSend } from "./changes.ts";
import { readMe } from "./me.ts";
import { feedQuery, mutedWordsQuery, selectiveKeys } from "./queries.ts";

type PersonChange = { on: boolean } & (
  | { kind: "follow"; followers: number }
  | { kind: "notify" | "mute" | "block" }
);

const personKey = (personId: string) => ["person", personId] as const;

function relationAfter(relation: Relation, { kind, on }: PersonChange): Relation {
  if (kind === "follow") return { ...relation, following: on, notified: false };
  if (kind === "notify") return { ...relation, notified: on };
  if (kind === "mute") return { ...relation, muting: on };
  // Blocking also ends following, both ways.
  return {
    ...relation,
    blocking: on,
    ...(on && { following: false, notified: false, followsYou: false }),
  };
}

const withPersonChange = <Shown extends PersonCard>(
  person: Shown,
  change: PersonChange,
): Shown => ({
  ...person,
  followers: change.kind === "follow" ? change.followers : person.followers,
  relation: person.relation && relationAfter(person.relation, change),
});

/** Someone as the reader should see them now, with a follow or a block that is on its way. */
export const usePendingPerson = <Shown extends PersonCard>(person: Shown): Shown =>
  usePendingChanges<PersonChange>(personKey(person.id)).reduce(withPersonChange, person);

/** Whether one of the two has blocked the other. */
export const isApart = ({ relation }: PersonCard) =>
  relation !== null && (relation.blocking || relation.blockedBy);

/**
 * True while someone is being blocked, or muted, so their posts can close at once. Muting only does
 * that in lists that leave out muted people.
 */
export const useIsClosing = (personId: string, isSelective: boolean) =>
  usePendingChanges<PersonChange>(personKey(personId)).some(
    ({ kind, on }) => on && (kind === "block" || (kind === "mute" && isSelective)),
  );

/** Follows someone, or stops. Quick taps reach the server in order. */
export function useFollow() {
  const send = useSend();
  return (person: PersonCard, onDone?: () => void) =>
    send((change, client) => {
      const on = !person.relation?.following;
      const followers = person.followers + (on ? 1 : -1);
      change(
        { kind: "follow", on, followers },
        {
          mutationKey: personKey(person.id),
          scope: { id: `follow ${person.id}` },
          mutationFn: () => api.people.follow({ id: person.id, on }),
          onSuccess: (relation) => {
            changePerson(client, person.id, (cached) => ({ ...cached, relation, followers }));
            const me = readMe(client)?.person;
            if (me)
              changePerson(client, me.id, (cached) => ({
                ...cached,
                following: cached.following + (on ? 1 : -1),
              }));
            // It has other people in it now, so it starts afresh the next time it is opened.
            client.removeQueries({ queryKey: feedQuery("following").queryKey, type: "inactive" });
            onDone?.();
          },
          meta: { failed: `You ${on ? "aren’t" : "are still"} following ${person.name}.` },
        },
      );
    });
}

/** Asks to be told on the day something of theirs goes out, or no longer. */
export function useNotify() {
  const send = useSend();
  return (person: PersonCard) =>
    send((change, client) => {
      const on = !person.relation?.notified;
      change(
        { kind: "notify", on },
        {
          mutationKey: personKey(person.id),
          scope: { id: `follow ${person.id}` },
          mutationFn: () => api.people.notify({ id: person.id, on }),
          onSuccess: (relation) =>
            changePerson(client, person.id, (cached) => ({ ...cached, relation })),
          meta: { failed: "That didn’t get saved." },
        },
      );
    });
}

const isBy =
  (personId: string) =>
  ({ post, repostedBy }: PostRow) =>
    post.author.id === personId || repostedBy?.id === personId;

/** Closes someone's posts where they are on screen, or brings them back. */
function putAway(client: QueryClient, personId: string, on: boolean, why: "mute" | "block") {
  const [replies, pages] = [orpc.posts.replies.key(), orpc.posts.get.key()];
  if (on) {
    closeRows(client, isBy(personId), why === "mute" ? selectiveKeys : undefined);
    leaveOut(client, personId, "missing", replies);
    // A muted person's posts can still be opened.
    if (why === "block") leaveOut(client, personId, "blocked", pages);
    return;
  }
  reopenRows(client, isBy(personId));
  for (const queryKey of [replies, pages]) void client.invalidateQueries({ queryKey });
}

/** Hides someone from your feeds and notifications. Nobody is told. */
export function useMute() {
  const send = useSend();
  return (person: { id: string; name: string }, on: boolean, onDone?: () => void) =>
    send((change, client) =>
      change(
        { kind: "mute", on },
        {
          mutationKey: personKey(person.id),
          scope: { id: `mute ${person.id}` },
          mutationFn: () => api.people.mute({ id: person.id, on }),
          onSuccess: (relation) => {
            changePerson(client, person.id, (cached) => ({ ...cached, relation }));
            putAway(client, person.id, on, "mute");
            onDone?.();
          },
          meta: { failed: `${person.name} ${on ? "didn’t get" : "is still"} muted.` },
        },
      ),
    );
}

/** Neither sees the other's posts from now on, and following ends both ways. */
export function useBlock() {
  const send = useSend();
  return (person: { id: string; name: string }, on: boolean, onDone?: () => void) =>
    send((change, client) =>
      change(
        { kind: "block", on },
        {
          mutationKey: personKey(person.id),
          scope: { id: `block ${person.id}` },
          mutationFn: () => api.people.block({ id: person.id, on }),
          onSuccess: (relation) => {
            changePerson(client, person.id, (cached) => ({ ...cached, relation }));
            putAway(client, person.id, on, "block");
            // Whatever of theirs is on other pages is gone, or back.
            void client.invalidateQueries({ queryKey: orpc.key(), type: "inactive" });
            void client.invalidateQueries({ queryKey: orpc.people.feed.key() });
            onDone?.();
          },
          meta: { failed: `${person.name} ${on ? "didn’t get" : "is still"} blocked.` },
        },
      ),
    );
}

const MUTED_WORDS_KEY = ["muted-words"] as const;

/** Words whose posts you don't want to see, the latest first. */
export function useMutedWords() {
  const { data } = useSuspenseQuery(mutedWordsQuery);
  const send = useSend();
  const words = usePendingChanges<{ word: string; on: boolean }>(MUTED_WORDS_KEY).reduce(
    (shown, { word, on }) => [...(on ? [word] : []), ...shown.filter((other) => other !== word)],
    data,
  );
  const set = (word: string, on: boolean) =>
    send((change, client) =>
      change(
        { word, on },
        {
          mutationKey: MUTED_WORDS_KEY,
          scope: { id: "muted words" },
          mutationFn: () => api.me.setWord({ word, on }),
          onSuccess: (now) => {
            client.setQueryData(mutedWordsQuery.queryKey, now);
            // What was left out before may belong in a feed now, and the other way round.
            client.removeQueries({ queryKey: orpc.feeds.list.key(), type: "inactive" });
          },
          meta: { failed: `“${word}” ${on ? "didn’t get" : "is still"} muted.` },
        },
      ),
    );
  return { words, set };
}

export function useReportPerson() {
  const send = useSend();
  return (personId: string, reason: ReportReason, onDone: () => void) =>
    send((change) =>
      change(undefined, {
        mutationFn: () => api.people.report({ id: personId, reason }),
        onSuccess: onDone,
        meta: { failed: "The report didn’t go through." },
      }),
    );
}
