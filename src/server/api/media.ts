import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const media = {
  start: signedIn.media.start.handler(todo),
  link: signedIn.media.link.handler(todo),
};
