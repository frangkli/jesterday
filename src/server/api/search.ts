import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const search = {
  posts: signedIn.search.posts.handler(todo),
  people: signedIn.search.people.handler(todo),
  trends: signedIn.search.trends.handler(todo),
};
