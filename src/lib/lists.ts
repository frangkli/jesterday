import { type QueryClient, useSuspenseQuery } from "@tanstack/react-query";

import type { List } from "#/shared/contract.ts";

import { api, orpc } from "./api.ts";
import { usePendingChanges, useSend } from "./changes.ts";
import { useMe } from "./me.ts";
import { feedQuery, joinedListsQuery, listQuery, listsQuery, listsWithQuery } from "./queries.ts";

export type ListFields = Pick<List, "name" | "description" | "private">;

/** Each says how things are afterwards, so laying it over an answer that has it changes nothing. */
type ListChange =
  | { kind: "pin"; id: string; on: boolean }
  | { kind: "order"; ids: string[] }
  | { kind: "follow"; id: string; on: boolean; followers: number }
  | { kind: "member"; id: string; personId: string; on: boolean; members: number }
  | { kind: "remove"; id: string };

const LISTS_KEY = ["lists"] as const;

/** Pinned ones come first, in an order of their own. One that joins or leaves them changes places. */
function withPinnedList(lists: List[], id: string, pinned: boolean) {
  const list = lists.find((one) => one.id === id);
  if (!list || list.mine.pinned === pinned) return lists;
  const others = lists.filter((one) => one !== list);
  const place = others.filter(({ mine }) => mine.pinned).length;
  return others.toSpliced(place, 0, { ...list, mine: { ...list.mine, pinned, following: true } });
}

function withListChange(lists: List[], change: ListChange, personId?: string): List[] {
  switch (change.kind) {
    case "pin":
      return withPinnedList(lists, change.id, change.on);
    case "order":
      return [
        ...change.ids.flatMap((id) => lists.find((list) => list.id === id) ?? []),
        ...lists.filter(({ id }) => !change.ids.includes(id)),
      ];
    case "remove":
      return lists.filter(({ id }) => id !== change.id);
    case "follow":
    case "member":
      return lists.map((list) => {
        if (list.id !== change.id) return list;
        if (change.kind === "member")
          return {
            ...list,
            members: change.members,
            has: change.personId === personId ? change.on : list.has,
          };
        const { on, followers } = change;
        return {
          ...list,
          followers,
          mine: { ...list.mine, following: on, pinned: on && list.mine.pinned },
        };
      });
  }
}

/** Those that other people put you in, without the ones you are just leaving. */
export function useJoinedLists() {
  const { data } = useSuspenseQuery(joinedListsQuery);
  const { person: me } = useMe();
  const leaving = new Set(
    usePendingChanges<ListChange>(LISTS_KEY).flatMap((change) =>
      change.kind === "member" && change.personId === me?.id && !change.on ? change.id : [],
    ),
  );
  return data.filter(({ id }) => !leaving.has(id));
}

const usePendingLists = (lists: List[], personId?: string) =>
  usePendingChanges<ListChange>(LISTS_KEY).reduce(
    (shown, change) => withListChange(shown, change, personId),
    lists,
  );

/** Yours and the ones you follow, pinned first. */
export const useLists = () => usePendingLists(useSuspenseQuery(listsQuery).data);

/** The same, each with whether this person is in it. */
export const useListsWith = (personId: string) =>
  usePendingLists(useSuspenseQuery(listsWithQuery(personId)).data, personId);

export function useList(id: string) {
  const { data } = useSuspenseQuery(listQuery(id));
  // One that is being deleted keeps its page until there is another page to go to.
  return usePendingLists([data])[0] ?? data;
}

/** Waited for, so a change stays laid over the lists until the lists have it themselves. */
const refreshLists = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: orpc.lists.all.key() }),
    client.invalidateQueries({ queryKey: orpc.lists.get.key() }),
    client.invalidateQueries({ queryKey: orpc.lists.joined.key() }),
  ]);

/** Someone came or went, so its feed starts afresh the next time it is opened. */
const forgetFeed = (client: QueryClient, id: string) =>
  client.removeQueries({ queryKey: feedQuery(`list:${id}`).queryKey, type: "inactive" });

/** Everything that changes a list at once. Making and editing one waits for the server instead. */
export function useListChanges() {
  const send = useSend();
  const change = (
    next: ListChange,
    act: () => Promise<unknown>,
    failed: string,
    { onDone, onFail }: { onDone?: () => void; onFail?: () => void } = {},
  ) =>
    send((lay, client) =>
      lay(next, {
        mutationKey: LISTS_KEY,
        // One at a time: the order in which lists are pinned is the order they have.
        scope: { id: "lists" },
        mutationFn: act,
        onSuccess: async () => {
          if (next.kind === "member") forgetFeed(client, next.id);
          await refreshLists(client);
          onDone?.();
        },
        onError: onFail,
        meta: { failed },
      }),
    );
  return {
    pin: ({ id, name }: List, on: boolean) =>
      change(
        { kind: "pin", id, on },
        () => api.lists.pin({ id, on }),
        `“${name}” ${on ? "didn’t get" : "is still"} pinned.`,
      ),
    order: (ids: string[]) =>
      change(
        { kind: "order", ids },
        () => api.lists.order({ ids }),
        "The lists are still in their old order.",
      ),
    follow: ({ id, name, followers }: List, on: boolean) =>
      change(
        { kind: "follow", id, on, followers: followers + (on ? 1 : -1) },
        () => api.lists.follow({ id, on }),
        `You ${on ? "aren’t" : "are still"} following “${name}”.`,
      ),
    setMember: (
      { id, name, members }: List,
      person: { id: string; name: string },
      on: boolean,
      after?: { onDone: () => void; onFail: () => void },
    ) =>
      change(
        { kind: "member", id, personId: person.id, on, members: members + (on ? 1 : -1) },
        () => api.lists.setMember({ id, personId: person.id, on }),
        `${person.name} ${on ? "didn’t get into" : "is still in"} “${name}”.`,
        after,
      ),
    remove: ({ id, name }: List) =>
      change({ kind: "remove", id }, () => api.lists.remove({ id }), `“${name}” is still there.`),
  };
}
