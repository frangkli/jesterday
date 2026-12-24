import { db } from "../db.ts";
import { listDrafts, removeDraft, saveDraft } from "../posts/drafts.ts";
import { signedIn } from "./base.ts";

export const drafts = {
  list: signedIn.drafts.list.handler(({ context }) => listDrafts(db(), context.viewer)),
  save: signedIn.drafts.save.handler(({ context, input }) =>
    saveDraft(db(), context.viewer, input),
  ),
  remove: signedIn.drafts.remove.handler(async ({ context, input }) => {
    await removeDraft(db(), context.viewer, input.id);
    return { ok: true };
  }),
};
