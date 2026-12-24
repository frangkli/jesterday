import { db } from "../db.ts";
import { listNotifications, markSeen } from "../people/notifications.ts";
import { signedIn } from "./base.ts";

export const notifications = {
  list: signedIn.notifications.list.handler(({ context, input }) =>
    listNotifications(db(), context.viewer, input.tab, input.cursor),
  ),
  seen: signedIn.notifications.seen.handler(async ({ context }) => {
    await markSeen(db(), context.viewer);
    return { ok: true };
  }),
};
