import type { QueryClient } from "@tanstack/react-query";

import type { FeedRow, Gone, Person, PersonCard, PlainPost, Post } from "#/shared/contract.ts";

/** What a change makes of one thing. Null takes it out of the list it is in. */
type NodeChange = (node: object) => object | null;

/**
 * Runs `change` on every object inside `value`, from the outside in. Whatever stays the same is
 * still the same object, so only what changed is drawn again.
 */
export function changeInside(value: unknown, change: NodeChange): unknown {
  if (typeof value !== "object" || value === null) return value;
  if (Array.isArray(value)) {
    const items: unknown[] = value;
    const next = items
      .map((item) => changeInside(item, change))
      .filter((item, index) => item !== null || items[index] === null);
    return next.length === items.length && next.every((item, index) => item === items[index])
      ? items
      : next;
  }
  const next = change(value);
  const children = Object.entries(next ?? {}).flatMap(([key, child]) => {
    const changed = changeInside(child, change);
    return changed === child ? [] : [[key, changed]];
  });
  return children.length === 0 ? next : { ...next, ...Object.fromEntries(children) };
}

/**
 * Changes something everywhere it is cached, whichever page brought it: feeds, post pages, quotes,
 * search, notifications. `under` limits it to queries whose key starts like that.
 */
export function changeCached(client: QueryClient, change: NodeChange, under?: readonly unknown[]) {
  for (const { queryKey, state } of client.getQueryCache().findAll({ queryKey: under })) {
    const next = changeInside(state.data, change);
    // It is not newer than it was, so it still gets fetched again when its time comes.
    if (next !== state.data)
      client.setQueryData(queryKey, next, { updatedAt: state.dataUpdatedAt });
  }
}

export const isPost = (node: object): node is PlainPost => "parts" in node && "counts" in node;
/** Not one that is only quoted. */
const isWhole = (node: object): node is Post => isPost(node) && "quote" in node;
/** Deleting puts this in the place of a post, also where the server would never send it. */
export const isGone = (post: PlainPost | Gone): post is Gone => "gone" in post;
const isCard = (node: object): node is PersonCard => "relation" in node && "followers" in node;

export function changePost(
  client: QueryClient,
  id: string,
  change: (post: PlainPost) => PlainPost,
) {
  changeCached(client, (node) => (isPost(node) && node.id === id ? change(node) : node));
}

/** A post that some page already brought, so its own page can open before the server answers. */
export function findPost(client: QueryClient, id: string): Post | undefined {
  let found: Post | undefined;
  changeCached(client, (node) => {
    if (isWhole(node) && node.id === id) found = node;
    return node;
  });
  return found;
}

export function changePerson(
  client: QueryClient,
  id: string,
  change: (person: PersonCard) => PersonCard,
) {
  changeCached(client, (node) => (isCard(node) && node.id === id ? change(node) : node));
}

const isPerson = (node: object): node is Person => "handle" in node && "avatar" in node;

/** Someone who is named on some page, so their own can begin with that. */
export function findPerson(client: QueryClient, handle: string): Person | undefined {
  let found: Person | undefined;
  changeCached(client, (node) => {
    if (isPerson(node) && node.handle === handle) found = node;
    return node;
  });
  return found;
}

/** Someone has a new name, handle or photo. It shows on everything they are named on. */
export function changeName(client: QueryClient, { id, handle, name, avatar, hasBanner }: Person) {
  changeCached(client, (node) =>
    isPerson(node) && node.id === id ? { ...node, handle, name, avatar, hasBanner } : node,
  );
}

/** A feed row that closed while the reader was there. The next fetch leaves it out. */
export interface ClosedRow {
  kind: "closed";
  key: string;
  /** For undoing it. A function, so changes to what is cached don't look inside. */
  was: () => PostRow;
}
export type ShownRow = FeedRow | ClosedRow;
export type PostRow = Extract<FeedRow, { kind: "post" }>;

const isPostRow = (node: object): node is PostRow =>
  "kind" in node && node.kind === "post" && "repostedBy" in node;

export const asClosed = (row: PostRow): ClosedRow => ({
  kind: "closed",
  key: row.key,
  was: () => row,
});

/**
 * Closes every post row that matches, in place, so nothing else jumps. `under` are the lists to look
 * in, by how their keys start. Without it, all of them.
 */
export function closeRows(
  client: QueryClient,
  matches: (row: PostRow) => boolean,
  under: readonly (readonly unknown[] | undefined)[] = [undefined],
) {
  for (const key of under)
    changeCached(client, (node) => (isPostRow(node) && matches(node) ? asClosed(node) : node), key);
}

/** Takes someone's posts out of these conversations. Fetching them again brings them back. */
export function leaveOut(
  client: QueryClient,
  authorId: string,
  gone: Gone["gone"],
  under: readonly unknown[],
) {
  changeCached(
    client,
    (node): object => (isWhole(node) && node.author.id === authorId ? { id: node.id, gone } : node),
    under,
  );
}

const isClosedRow = (node: object): node is ClosedRow => "kind" in node && node.kind === "closed";

/** Opens them again. */
export function reopenRows(client: QueryClient, matches: (row: PostRow) => boolean) {
  changeCached(client, (node) => (isClosedRow(node) && matches(node.was()) ? node.was() : node));
}

/** The note that takes the place of a post, or of a repost when `dueAt` says when that was due. */
export const asNote = ({ key, post, repostedBy }: PostRow, dueAt = post.dueAt): FeedRow => ({
  kind: "deleted",
  key,
  author: repostedBy ?? post.author,
  what: repostedBy ? "repost" : "post",
  count: 1,
  dueAt,
  wasLive: true,
});

/** Turns a deleted post into the note that takes its place, wherever it is on screen. */
export function markDeleted(client: QueryClient, id: string) {
  const answered = findPost(client, id)?.replyTo;
  // At once, or for a moment there would be one more answer than anyone can see.
  if (answered)
    changePost(client, answered.id, ({ counts, ...post }) => ({
      ...post,
      counts: { ...counts, replies: Math.max(0, counts.replies - 1) },
    }));
  const gone: Gone = { id, gone: "deleted" };
  changeCached(client, (node) => {
    if (isPostRow(node) && node.post.id === id)
      // Its reposts go along with it, without a note of their own.
      return node.repostedBy ? asClosed(node) : asNote(node);
    return isPost(node) && node.id === id ? gone : node;
  });
}

interface DeletedRepost {
  id: string;
  /** The post it repeats, which stays. */
  repostOf: string;
  authorId: string;
  dueAt: string;
}

/** The same for a repost, by you or by someone else. If it was yours, you can repost again. */
export function markRepostDeleted(
  client: QueryClient,
  { id, repostOf, authorId, dueAt }: DeletedRepost,
) {
  changeCached(client, (node) =>
    isPostRow(node) && node.post.id === repostOf && node.repostedBy?.id === authorId
      ? asNote(node, dueAt)
      : node,
  );
  changePost(client, repostOf, (post) =>
    post.mine.repost?.id === id ? { ...post, mine: { ...post.mine, repost: null } } : post,
  );
}
