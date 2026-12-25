import { db } from "../db.ts";
import {
  countViews,
  setConversationMuted,
  setHidden,
  setLike,
  setPinned,
  setReplyHidden,
  setReplyPolicy,
  setSaved,
  untag,
  vote,
} from "../posts/act.ts";
import { listQuotes, listReactions, listSaved } from "../posts/pages.ts";
import { removePost, removeRepost } from "../posts/remove.ts";
import { listReplies, loadThread } from "../posts/thread.ts";
import { replyTo, schedulePost, scheduleRepost } from "../posts/write.ts";
import { reportPost } from "../reports.ts";
import { done, open, signedIn } from "./base.ts";

export const posts = {
  schedule: signedIn.posts.schedule.handler(({ context, input }) =>
    schedulePost(db(), context.viewer, input),
  ),
  reply: signedIn.posts.reply.handler(({ context, input }) => replyTo(db(), context.viewer, input)),
  get: open.posts.get.handler(({ context, input }) => loadThread(db(), context.viewer, input.id)),
  replies: open.posts.replies.handler(({ context, input }) =>
    listReplies(db(), context.viewer, input),
  ),
  remove: signedIn.posts.remove.handler(async ({ context, input }) => {
    await removePost(db(), context.viewer, input.id);
    return done;
  }),
  like: signedIn.posts.like.handler(({ context, input }) =>
    setLike(db(), context.viewer, input.id, input.on),
  ),
  save: signedIn.posts.save.handler(({ context, input }) =>
    setSaved(db(), context.viewer, input.id, input.on),
  ),
  vote: signedIn.posts.vote.handler(({ context, input }) =>
    vote(db(), context.viewer, input.id, input.choice),
  ),
  repost: signedIn.posts.repost.handler(({ context, input }) =>
    scheduleRepost(db(), context.viewer, input),
  ),
  unrepost: signedIn.posts.unrepost.handler(async ({ context, input }) => {
    await removeRepost(db(), context.viewer, input.postId);
    return done;
  }),
  pin: signedIn.posts.pin.handler(async ({ context, input }) => {
    await setPinned(db(), context.viewer, input.id, input.on);
    return done;
  }),
  policy: signedIn.posts.policy.handler(async ({ context, input }) => {
    await setReplyPolicy(db(), context.viewer, input.id, input.replyPolicy);
    return done;
  }),
  hide: signedIn.posts.hide.handler(async ({ context, input }) => {
    await setHidden(db(), context.viewer, input.id, input.on);
    return done;
  }),
  hideReply: signedIn.posts.hideReply.handler(async ({ context, input }) => {
    await setReplyHidden(db(), context.viewer, input.id, input.on);
    return done;
  }),
  mute: signedIn.posts.mute.handler(async ({ context, input }) => {
    await setConversationMuted(db(), context.viewer, input.id, input.on);
    return done;
  }),
  seen: signedIn.posts.seen.handler(async ({ context, input }) => {
    await countViews(db(), context.viewer, input.ids);
    return done;
  }),
  untag: signedIn.posts.untag.handler(async ({ context, input }) => {
    await untag(db(), context.viewer, input.id);
    return done;
  }),
  people: open.posts.people.handler(({ context, input }) =>
    listReactions(db(), context.viewer, input),
  ),
  quotes: open.posts.quotes.handler(({ context, input }) =>
    listQuotes(db(), context.viewer, input),
  ),
  report: signedIn.posts.report.handler(async ({ context, input }) => {
    await reportPost(db(), context.viewer, input.id, input.reason);
    return done;
  }),
  saved: signedIn.posts.saved.handler(({ context, input }) =>
    listSaved(db(), context.viewer, input.cursor),
  ),
};
