import { liveEvents } from "../live.ts";
import { open } from "./base.ts";
import { drafts } from "./drafts.ts";
import { feeds } from "./feeds.ts";
import { lists } from "./lists.ts";
import { me } from "./me.ts";
import { media } from "./media.ts";
import { notifications } from "./notifications.ts";
import { people } from "./people.ts";
import { posts } from "./posts.ts";
import { scheduled } from "./scheduled.ts";
import { search } from "./search.ts";

export const router = {
  me,
  feeds,
  posts,
  scheduled,
  drafts,
  people,
  search,
  notifications,
  lists,
  media,
  live: open.live.handler(({ context, signal }) => liveEvents(context.viewer, signal)),
};
