import { type QueryClient, queryOptions, skipToken, useQuery } from "@tanstack/react-query";

import type {
  Counts,
  Gone,
  Media,
  Person,
  PlainPost,
  Post,
  ReplyPolicy,
  ScheduledItem,
  ReportReason,
} from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { api, orpc } from "./api.ts";
import {
  changeCached,
  changePost,
  asClosed,
  closeRows,
  isGone,
  isPost,
  markDeleted,
  markRepostDeleted,
  asNote,
  type PostRow,
  reopenRows,
  type ShownRow,
} from "./cache.ts";
import { type Outcome, usePendingChanges, useSend } from "./changes.ts";
import { readMe, refreshMe } from "./me.ts";
import { useIsClosing } from "./people.ts";
import { profileQuery, savedQuery, scheduledQuery, selectiveKeys } from "./queries.ts";

type Mine = PlainPost["mine"];
type PostChange =
  | { kind: "like"; on: boolean; likes: number }
  | { kind: "save"; on: boolean; saves: number }
  | { kind: "vote"; choice: number }
  | { kind: "repost"; repost: Mine["repost"] }
  | { kind: "pin" | "mute" | "hideReply"; on: boolean }
  | { kind: "policy"; replyPolicy: ReplyPolicy }
  | ({ kind: "reply" } & Required<SentReply>)
  | { kind: "delete" | "hide" | "show" };

const postKey = (postId: string) => ["post", postId] as const;

function withPostChange<Shown extends PlainPost>(post: Shown, change: PostChange): Shown {
  const count = (counts: Partial<Counts>) => ({ ...post, counts: { ...post.counts, ...counts } });
  const mine = (changed: Partial<Mine>) => ({ mine: { ...post.mine, ...changed } });
  switch (change.kind) {
    case "like":
      return { ...count({ likes: change.likes }), ...mine({ liked: change.on }) };
    case "save":
      return { ...count({ saves: change.saves }), ...mine({ saved: change.on }) };
    case "vote":
      return { ...post, parts: withVote(post, change.choice) };
    case "repost":
      return { ...post, ...mine({ repost: change.repost }) };
    case "pin":
      return { ...post, ...mine({ pinned: change.on }) };
    case "mute":
      return { ...post, ...mine({ muted: change.on }) };
    case "hideReply":
      return { ...post, ...mine({ hidReply: change.on }) };
    case "policy":
      return { ...post, replyPolicy: change.replyPolicy };
    case "reply":
      return count({ replies: change.replies });
    case "delete":
    case "hide":
    case "show":
      return post;
  }
}

/** The results are the server's to tell, so until it answers only the choice shows. */
const withVote = ({ parts }: PlainPost, choice: number) =>
  parts.map((part) => (part.poll ? { ...part, poll: { ...part.poll, choice } } : part));

/** The post as its reader should see it now, with what they just did to it. */
export const usePending = <Shown extends PlainPost>(post: Shown): Shown =>
  usePendingChanges<PostChange>(postKey(post.id)).reduce(withPostChange, post);

/**
 * The same for its row in a list, which a deletion turns into a note, before the server has answered.
 * What someone hides or mutes only goes from a list that is selective.
 */
export function usePendingRow(row: ShownRow, isSelective: boolean): ShownRow {
  const post = row.kind === "post" ? row.post : undefined;
  const change = usePendingChanges<PostChange>(postKey(post?.id ?? "")).findLast(
    ({ kind }) => kind === "delete" || kind === "hide",
  );
  const isClosing = useIsClosing(post?.author.id ?? "", isSelective);
  if (row.kind !== "post") return row;
  if (isClosing || (change?.kind === "hide" && isSelective)) return asClosed(row);
  if (change?.kind === "delete") return row.repostedBy ? asClosed(row) : asNote(row);
  return row;
}

export const useIsDeleting = (postId: string) =>
  usePendingChanges<PostChange>(postKey(postId)).some(({ kind }) => kind === "delete");

/** The same for a repost of yours that is being taken back. */
export const useIsUnreposting = (postId: string) =>
  usePendingChanges<PostChange>(postKey(postId)).some(
    (change) => change.kind === "repost" && change.repost === null,
  );

/** Likes a post, or takes it back. Quick taps reach the server in order. */
export function useLike() {
  const send = useSend();
  return (post: PlainPost) =>
    send((change, client) => {
      const on = !post.mine.liked;
      change(
        { kind: "like", on, likes: post.counts.likes + (on ? 1 : -1) },
        {
          mutationKey: postKey(post.id),
          scope: { id: `like ${post.id}` },
          mutationFn: () => api.posts.like({ id: post.id, on }),
          onSuccess: (counts) =>
            changePost(client, post.id, (cached) => ({
              ...cached,
              counts,
              mine: { ...cached.mine, liked: on },
            })),
          meta: { failed: on ? "Your like didn’t go through." : "The like is still there." },
        },
      );
    });
}

export function useSave() {
  const send = useSend();
  return (post: PlainPost, onDone?: () => void) =>
    send((change, client) => {
      const on = !post.mine.saved;
      change(
        { kind: "save", on, saves: post.counts.saves + (on ? 1 : -1) },
        {
          mutationKey: postKey(post.id),
          scope: { id: `save ${post.id}` },
          mutationFn: () => api.posts.save({ id: post.id, on }),
          onSuccess: (counts) => {
            changePost(client, post.id, (cached) => ({
              ...cached,
              counts,
              mine: { ...cached.mine, saved: on },
            }));
            // Its place in the list of saved posts is the server's to say.
            void client.invalidateQueries({ queryKey: savedQuery.queryKey, refetchType: "none" });
            onDone?.();
          },
          meta: { failed: on ? "That didn’t get saved." : "It’s still in your saved posts." },
        },
      );
    });
}

export function useVote() {
  const send = useSend();
  return (post: PlainPost, choice: number) =>
    send((change, client) =>
      change(
        { kind: "vote", choice },
        {
          mutationKey: postKey(post.id),
          mutationFn: () => api.posts.vote({ id: post.id, choice }),
          onSuccess: (poll) =>
            changePost(client, post.id, (cached) => ({
              ...cached,
              parts: cached.parts.map((part) => (part.poll ? { ...part, poll } : part)),
            })),
          meta: { failed: "Your vote didn’t go through." },
        },
      ),
    );
}

/** After something of yours was scheduled, went out or was deleted: what waits, and every number of it. */
export function refreshOwn(client: QueryClient) {
  const handle = readMe(client)?.person?.handle;
  return Promise.all([
    refreshMe(client),
    client.invalidateQueries({ queryKey: scheduledQuery.queryKey }),
    handle && client.invalidateQueries({ queryKey: profileQuery(handle).queryKey }),
  ]);
}

/** Schedules a repost. */
export function useRepost() {
  const send = useSend();
  return (post: PlainPost, dueAt: Date, onDone?: () => void) =>
    send((change, client) => {
      const repost = { id: newId(), dueAt: dueAt.toISOString(), live: false };
      change(
        { kind: "repost", repost },
        {
          mutationKey: postKey(post.id),
          scope: { id: `repost ${post.id}` },
          mutationFn: () =>
            api.posts.repost({ postId: post.id, id: repost.id, dueAt: repost.dueAt }),
          onSuccess: (item) => {
            changePost(client, post.id, (cached) => ({
              ...cached,
              mine: { ...cached.mine, repost: { ...repost, id: item.id, dueAt: item.dueAt } },
            }));
            void refreshOwn(client);
            onDone?.();
          },
          meta: { failed: "The repost didn’t get scheduled." },
        },
      );
    });
}

/** Takes back your repost, waiting or already out. */
export function useUnrepost() {
  const send = useSend();
  return (post: PlainPost, onDone?: () => void) =>
    send((change, client) => {
      const { repost } = post.mine;
      if (!repost) return;
      const author = readMe(client)?.person;
      change(
        { kind: "repost", repost: null },
        {
          mutationKey: postKey(post.id),
          scope: { id: `repost ${post.id}` },
          mutationFn: () => api.posts.unrepost({ postId: post.id }),
          onSuccess: () => {
            if (author)
              markRepostDeleted(client, {
                id: repost.id,
                repostOf: post.id,
                authorId: author.id,
                dueAt: repost.dueAt,
              });
            void refreshOwn(client);
            onDone?.();
          },
          meta: { failed: "The repost is still there." },
        },
      );
    });
}

/** Takes a repost that won't go out off your list. Nobody else hears of it. */
export function useDropRepost() {
  const send = useSend();
  return ({ id, post }: ScheduledItem) =>
    send((change, client) =>
      change(
        { kind: "repost", repost: null },
        {
          mutationKey: postKey(post.id),
          mutationFn: () => api.posts.remove({ id }),
          onSuccess: () => {
            client.setQueryData(scheduledQuery.queryKey, (items) =>
              items?.filter((item) => item.id !== id),
            );
            void refreshOwn(client);
          },
          meta: { failed: "The repost is still there." },
        },
      ),
    );
}

/** Deletes a post of yours, or a reply. Where it was, a note takes its place. */
export function useDeletePost() {
  const send = useSend();
  return (post: PlainPost, onDone?: () => void) =>
    send((change, client) =>
      change(
        { kind: "delete" },
        {
          mutationKey: postKey(post.id),
          mutationFn: () => api.posts.remove({ id: post.id }),
          onSuccess: () => {
            markDeleted(client, post.id);
            void refreshOwn(client);
            onDone?.();
          },
          meta: { failed: "The post is still there." },
        },
      ),
    );
}

/** "Not interested": closes it in your feeds, or brings it back. */
export function useHidePost() {
  const send = useSend();
  return (post: PlainPost, on: boolean, onDone?: () => void) =>
    send((change, client) => {
      const isIt = (row: PostRow) => row.post.id === post.id;
      change(
        { kind: on ? "hide" : "show" },
        {
          mutationKey: postKey(post.id),
          scope: { id: `hide ${post.id}` },
          mutationFn: () => api.posts.hide({ id: post.id, on }),
          onSuccess: () => {
            if (on) closeRows(client, isIt, selectiveKeys);
            else reopenRows(client, isIt);
            onDone?.();
          },
          meta: { failed: on ? "The post is still in your feed." : "The post is still hidden." },
        },
      );
    });
}

/** Hides a reply in a conversation you started, from everyone, or shows it again. */
export function useHideReply() {
  const send = useSend();
  return (post: PlainPost, on: boolean, onDone?: () => void) =>
    send((change, client) =>
      change(
        { kind: "hideReply", on },
        {
          mutationKey: postKey(post.id),
          scope: { id: `hide reply ${post.id}` },
          mutationFn: () => api.posts.hideReply({ id: post.id, on }),
          onSuccess: () => {
            changePost(client, post.id, (cached) => ({
              ...cached,
              mine: { ...cached.mine, hidReply: on },
            }));
            // It closes in the list it was in, and the list it belongs to now is fetched again.
            const id = post.replyTo?.id;
            void client.invalidateQueries({
              queryKey: orpc.posts.replies.key({ input: on ? { id, only: "hidden" } : { id } }),
            });
            onDone?.();
          },
          meta: { failed: on ? "The reply is still there." : "The reply is still hidden." },
        },
      ),
    );
}

/** Whether you hid a reply. Undefined when that isn't yours to decide. */
export function useHidReply(post: Post | Gone) {
  const change = usePendingChanges<PostChange>(postKey(post.id)).findLast(
    ({ kind }) => kind === "hideReply",
  );
  if (change?.kind === "hideReply") return change.on;
  return isGone(post) ? undefined : post.mine.hidReply;
}

export function usePin() {
  const send = useSend();
  return (post: PlainPost, onDone?: () => void) =>
    send((change, client) => {
      const on = !post.mine.pinned;
      change(
        { kind: "pin", on },
        {
          mutationKey: postKey(post.id),
          mutationFn: () => api.posts.pin({ id: post.id, on }),
          onSuccess: () => {
            // There is one at most, so pinning this one lets go of the other.
            changeCached(client, (node) =>
              isPost(node) ? withPinnedPost(node, post.id, on) : node,
            );
            void client.invalidateQueries({ queryKey: orpc.people.feed.key() });
            onDone?.();
          },
          meta: { failed: on ? "The post didn’t get pinned." : "The post is still pinned." },
        },
      );
    });
}

function withPinnedPost(post: PlainPost, id: string, on: boolean): PlainPost {
  const pinned = on && post.id === id;
  return post.mine.pinned === pinned ? post : { ...post, mine: { ...post.mine, pinned } };
}

/** Stops notifications about a conversation, or starts them again. */
export function useMuteConversation() {
  const send = useSend();
  return (post: PlainPost, onDone?: () => void) =>
    send((change, client) => {
      const on = !post.mine.muted;
      change(
        { kind: "mute", on },
        {
          mutationKey: postKey(post.id),
          mutationFn: () => api.posts.mute({ id: post.id, on }),
          onSuccess: () => {
            changePost(client, post.id, (cached) => ({
              ...cached,
              mine: { ...cached.mine, muted: on },
            }));
            onDone?.();
          },
          meta: { failed: "That didn’t get saved." },
        },
      );
    });
}

export function useReplyPolicy() {
  const send = useSend();
  return (post: PlainPost, replyPolicy: ReplyPolicy, onDone?: () => void) =>
    send((change, client) =>
      change(
        { kind: "policy", replyPolicy },
        {
          mutationKey: postKey(post.id),
          mutationFn: () => api.posts.policy({ id: post.id, replyPolicy }),
          onSuccess: () => {
            changePost(client, post.id, (cached) => ({ ...cached, replyPolicy }));
            onDone?.();
          },
          meta: { failed: "Who can reply didn’t change." },
        },
      ),
    );
}

/** Takes your name off a post that someone tagged you in. */
export function useUntag() {
  const send = useSend();
  return (post: PlainPost, onDone: () => void) =>
    send((change, client) => {
      const me = readMe(client)?.person;
      change(undefined, {
        mutationFn: () => api.posts.untag({ id: post.id }),
        onSuccess: () => {
          changePost(client, post.id, (cached) => ({
            ...cached,
            tagged: cached.tagged.filter(({ id }) => id !== me?.id),
          }));
          onDone();
        },
        meta: { failed: "You’re still tagged." },
      });
    });
}

export function useReportPost() {
  const send = useSend();
  return (postId: string, reason: ReportReason, onDone: () => void) =>
    send((change) =>
      change(undefined, {
        mutationFn: () => api.posts.report({ id: postId, reason }),
        onSuccess: onDone,
        meta: { failed: "The report didn’t go through." },
      }),
    );
}

/* Replies are the one thing that goes out at once. */

/** What someone wrote as an answer. */
export interface NewReply {
  id: string;
  text: string;
  media: Media[];
  /** Its writer closed the preview of the link in it. */
  noLink: boolean;
  /** How many answers there are with this one. */
  replies: number;
}

/** An answer of yours, for showing it where it belongs until the page is loaded again. */
export interface SentReply {
  /** What it answers. */
  to: string;
  reply: Post | Gone;
  /** Only while it is on its way. */
  replies?: number;
}

/**
 * What you answered since the site was opened, oldest first. Nobody is asked for it, but it is in the
 * cache, so likes and deletions reach it.
 */
const sentQuery = queryOptions<SentReply[]>({ queryKey: ["sent replies"], queryFn: skipToken });

/** The answer as everyone will see it, before the server has it. */
function toPost(post: PlainPost, { id, text, media }: NewReply, author: Person): Post {
  const now = new Date().toISOString();
  return {
    id,
    author,
    kind: "reply",
    parts: [{ text, media, poll: null, link: null }],
    partCount: 1,
    writtenAt: now,
    dueAt: now,
    publishedAt: now,
    replyTo: { id: post.id, rootId: post.replyTo?.rootId ?? post.id, author: post.author },
    replyPolicy: post.replyPolicy,
    canReply: true,
    sensitive: false,
    tagged: [],
    counts: { replies: 0, reposts: 0, quotes: 0, likes: 0, saves: 0, views: 0 },
    mine: { liked: false, saved: false, repost: null, pinned: false, muted: false },
    quote: null,
  };
}

/** What was written is lost here, so `onError` has to bring it back. */
export function useReply() {
  const send = useSend();
  return (post: PlainPost, written: NewReply, { onDone, onError }: Outcome) =>
    send((change, client) => {
      const author = readMe(client)?.person;
      if (!author) return;
      const { replies, ...body } = written;
      change(
        { kind: "reply", to: post.id, reply: toPost(post, written, author), replies },
        {
          mutationKey: postKey(post.id),
          scope: { id: `reply ${post.id}` },
          mutationFn: () =>
            api.posts.reply({
              ...body,
              postId: post.id,
              media: body.media.map(({ id, alt }) => ({ id, alt })),
            }),
          onSuccess: (reply) => {
            client.setQueryData(sentQuery.queryKey, (sent = []) => [
              ...sent,
              { to: post.id, reply },
            ]);
            // A live event may have counted it already.
            changePost(client, post.id, ({ counts, ...cached }) => ({
              ...cached,
              counts: { ...counts, replies: Math.max(counts.replies, replies) },
            }));
            onDone();
          },
          onError,
        },
      );
    });
}

/** Everything you answered, with what is still on its way at the end. */
export function useSentReplies(): SentReply[] {
  const { data: sent = [] } = useQuery(sentQuery);
  const sending = usePendingChanges<PostChange>(["post"]).filter(
    (change) => change.kind === "reply",
  );
  const isThere = new Set(sent.map(({ reply }) => reply.id));
  return [...sent, ...sending.filter(({ reply }) => !isThere.has(reply.id))];
}
