import { db } from "../db.ts";
import { listTrends, searchPosts } from "../feeds/search.ts";
import { searchPeople } from "../people/find.ts";
import { open } from "./base.ts";

export const search = {
  posts: open.search.posts.handler(({ context, input }) =>
    searchPosts(db(), context.viewer, { ...input, timeZone: context.timeZone }),
  ),
  people: open.search.people.handler(({ context, input }) =>
    searchPeople(db(), context.viewer, input.q, input.cursor),
  ),
  trends: open.search.trends.handler(({ context }) => listTrends(db(), context.viewer)),
};
