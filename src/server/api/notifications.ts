import { db } from "../db.ts";
import { countNew, listNotifications, markSeen } from "../people/notifications.ts";
import { done, signedIn } from "./base.ts";

export const notifications = {
  list: signedIn.notifications.list.handler(({ context, input }) =>
    listNotifications(db(), context.viewer, input.tab, {
      cursor: input.cursor,
      timeZone: context.timeZone,
    }),
  ),
  fresh: signedIn.notifications.fresh.handler(({ context, input }) =>
    countNew(db(), context.viewer, {
      tab: input.tab,
      since: new Date(input.since),
      timeZone: context.timeZone,
    }),
  ),
  seen: signedIn.notifications.seen.handler(async ({ context }) => {
    await markSeen(db(), context.viewer);
    return done;
  }),
};
