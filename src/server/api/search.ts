import { connect, type Database, db } from "../db.ts";
import { env } from "../env.ts";
import { findTags, listTrends, searchPosts } from "../feeds/search.ts";
import { searchPeople } from "../people/find.ts";
import { open } from "./base.ts";

let own: Database | undefined;
/**
 * A few connections for looking through everything ever written, which takes the longest of all that
 * people ask for. Whoever sends hundreds of searches, and perhaps leaves, then only holds up others
 * who search.
 */
const searchDb = () => (own ??= connect(env().DATABASE_URL, 3));

export const search = {
  posts: open.search.posts.handler(({ context, input }) =>
    searchPosts(searchDb(), context.viewer, { ...input, timeZone: context.timeZone }),
  ),
  people: open.search.people.handler(({ context, input }) =>
    searchPeople(db(), context.viewer, input),
  ),
  tags: open.search.tags.handler(({ context, input }) => findTags(db(), context.viewer, input.q)),
  trends: open.search.trends.handler(({ context }) => listTrends(db(), context.viewer)),
};
