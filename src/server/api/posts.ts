import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const posts = {
  schedule: signedIn.posts.schedule.handler(todo),
  reply: signedIn.posts.reply.handler(todo),
  get: signedIn.posts.get.handler(todo),
  replies: signedIn.posts.replies.handler(todo),
  remove: signedIn.posts.remove.handler(todo),
  like: signedIn.posts.like.handler(todo),
  save: signedIn.posts.save.handler(todo),
  vote: signedIn.posts.vote.handler(todo),
  repost: signedIn.posts.repost.handler(todo),
  unrepost: signedIn.posts.unrepost.handler(todo),
  pin: signedIn.posts.pin.handler(todo),
  policy: signedIn.posts.policy.handler(todo),
  hide: signedIn.posts.hide.handler(todo),
  mute: signedIn.posts.mute.handler(todo),
  seen: signedIn.posts.seen.handler(todo),
  people: signedIn.posts.people.handler(todo),
  quotes: signedIn.posts.quotes.handler(todo),
  report: signedIn.posts.report.handler(todo),
  saved: signedIn.posts.saved.handler(todo),
};
