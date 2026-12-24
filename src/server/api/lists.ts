import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const lists = {
  all: signedIn.lists.all.handler(todo),
  get: signedIn.lists.get.handler(todo),
  create: signedIn.lists.create.handler(todo),
  update: signedIn.lists.update.handler(todo),
  remove: signedIn.lists.remove.handler(todo),
  people: signedIn.lists.people.handler(todo),
  setMember: signedIn.lists.setMember.handler(todo),
  follow: signedIn.lists.follow.handler(todo),
  pin: signedIn.lists.pin.handler(todo),
};
