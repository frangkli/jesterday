import { db } from "../db.ts";
import { freshRows, homeFeed } from "../feeds/home.ts";
import { open } from "./base.ts";

export const feeds = {
  list: open.feeds.list.handler(({ context, input }) =>
    homeFeed(db(), context.viewer, input.name, input.cursor),
  ),
  fresh: open.feeds.fresh.handler(({ context, input }) =>
    freshRows(db(), context.viewer, input.name, new Date(input.since)),
  ),
};
