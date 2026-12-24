import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const feeds = {
  list: signedIn.feeds.list.handler(todo),
  fresh: signedIn.feeds.fresh.handler(todo),
};
