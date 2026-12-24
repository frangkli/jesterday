import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const drafts = {
  list: signedIn.drafts.list.handler(todo),
  save: signedIn.drafts.save.handler(todo),
  remove: signedIn.drafts.remove.handler(todo),
};
