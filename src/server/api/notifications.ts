import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const notifications = {
  list: signedIn.notifications.list.handler(todo),
  seen: signedIn.notifications.seen.handler(todo),
};
