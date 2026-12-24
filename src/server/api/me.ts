import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const me = {
  get: signedIn.me.get.handler(todo),
  handle: signedIn.me.handle.handler(todo),
  setup: signedIn.me.setup.handler(todo),
  update: signedIn.me.update.handler(todo),
  remove: signedIn.me.remove.handler(todo),
  muted: signedIn.me.muted.handler(todo),
  blocked: signedIn.me.blocked.handler(todo),
  words: signedIn.me.words.handler(todo),
  setWord: signedIn.me.setWord.handler(todo),
};
