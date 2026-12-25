import { db } from "../db.ts";
import { countFresh, loadHomeFeed } from "../feeds/home.ts";
import { open } from "./base.ts";

export const feeds = {
  list: open.feeds.list.handler(({ context, input }) =>
    loadHomeFeed(db(), context.viewer, input.name, {
      cursor: input.cursor,
      since: input.since === undefined ? undefined : new Date(input.since),
      timeZone: context.timeZone,
    }),
  ),
  fresh: open.feeds.fresh.handler(({ context, input }) =>
    countFresh(db(), context.viewer, input.name, new Date(input.since)),
  ),
};
