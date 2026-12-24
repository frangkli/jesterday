import {
  loadMe,
  problemWith,
  removeProfile,
  setUpProfile,
  updateProfile,
} from "../auth/profile.ts";
import { db } from "../db.ts";
import { blockedPeople, mutedPeople, mutedWords, setMutedWord } from "../people/settings.ts";
import { open, signedIn } from "./base.ts";

export const me = {
  get: open.me.get.handler(({ context }) => loadMe(db(), context.viewer)),
  handle: open.me.handle.handler(async ({ context, input }) => ({
    problem: await problemWith(db(), context.viewer, input.handle),
  })),
  // Open, because someone without a profile is not a viewer yet. It checks the sign-in itself.
  setup: open.me.setup.handler(({ input }) => setUpProfile(db(), input)),
  update: signedIn.me.update.handler(({ context, input }) =>
    updateProfile(db(), context.viewer, input),
  ),
  remove: signedIn.me.remove.handler(async ({ context, input }) => {
    await removeProfile(db(), context.viewer, input.handle);
    return { ok: true };
  }),
  muted: signedIn.me.muted.handler(({ context, input }) =>
    mutedPeople(db(), context.viewer, input.cursor),
  ),
  blocked: signedIn.me.blocked.handler(({ context, input }) =>
    blockedPeople(db(), context.viewer, input.cursor),
  ),
  words: signedIn.me.words.handler(({ context }) => mutedWords(db(), context.viewer)),
  setWord: signedIn.me.setWord.handler(({ context, input }) =>
    setMutedWord(db(), context.viewer, input.word, input.on),
  ),
};
