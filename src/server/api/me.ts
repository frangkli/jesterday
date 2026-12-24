import {
  findHandleProblem,
  loadMe,
  removeProfile,
  setUpProfile,
  updateProfile,
} from "../auth/profile.ts";
import { db } from "../db.ts";
import { listBlocked, listMuted, listMutedWords, setMutedWord } from "../people/settings.ts";
import { done, open, signedIn } from "./base.ts";

export const me = {
  get: open.me.get.handler(({ context }) => loadMe(db(), context.viewer, context.headers)),
  handle: open.me.handle.handler(async ({ context, input }) => ({
    problem: await findHandleProblem(db(), context.viewer, input.handle),
  })),
  // Open, because someone without a profile is not a viewer yet. It checks the sign-in itself.
  setup: open.me.setup.handler(({ context, input }) => setUpProfile(db(), input, context.headers)),
  update: signedIn.me.update.handler(({ context, input }) =>
    updateProfile(db(), context.viewer, input),
  ),
  remove: signedIn.me.remove.handler(async ({ context, input }) => {
    await removeProfile(db(), context.viewer, input.handle);
    return done;
  }),
  muted: signedIn.me.muted.handler(({ context, input }) =>
    listMuted(db(), context.viewer, input.cursor),
  ),
  blocked: signedIn.me.blocked.handler(({ context, input }) =>
    listBlocked(db(), context.viewer, input.cursor),
  ),
  words: signedIn.me.words.handler(({ context }) => listMutedWords(db(), context.viewer)),
  setWord: signedIn.me.setWord.handler(({ context, input }) =>
    setMutedWord(db(), context.viewer, input.word, input.on),
  ),
};
