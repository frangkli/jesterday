import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const scheduled = {
  list: signedIn.scheduled.list.handler(todo),
};
