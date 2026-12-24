import { db } from "../db.ts";
import { listScheduled } from "../posts/scheduled.ts";
import { signedIn } from "./base.ts";

export const scheduled = {
  list: signedIn.scheduled.list.handler(({ context }) => listScheduled(db(), context.viewer)),
};
