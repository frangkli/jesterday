import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const people = {
  get: signedIn.people.get.handler(todo),
  feed: signedIn.people.feed.handler(todo),
  follow: signedIn.people.follow.handler(todo),
  mute: signedIn.people.mute.handler(todo),
  block: signedIn.people.block.handler(todo),
  connections: signedIn.people.connections.handler(todo),
  suggested: signedIn.people.suggested.handler(todo),
  find: signedIn.people.find.handler(todo),
  report: signedIn.people.report.handler(todo),
};
