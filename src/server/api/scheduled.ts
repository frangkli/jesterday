import { db } from "../db.ts";
import { loadScheduled } from "../posts/scheduled.ts";
import { signedIn } from "./base.ts";

export const scheduled = {
  list: signedIn.scheduled.list.handler(({ context }) => loadScheduled(db(), context.viewer)),
};
