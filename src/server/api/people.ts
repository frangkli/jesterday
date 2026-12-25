import { db } from "../db.ts";
import { loadProfileFeed } from "../feeds/profile.ts";
import { findPeople, suggestPeople } from "../people/find.ts";
import { findByHandle, listConnections, loadProfile } from "../people/profile.ts";
import { setBlock, setFollow, setMute, setNotified } from "../people/relations.ts";
import { reportPerson } from "../reports.ts";
import { done, open, signedIn } from "./base.ts";

export const people = {
  get: open.people.get.handler(async ({ context, input }) =>
    loadProfile(db(), context.viewer, await findByHandle(db(), input.handle)),
  ),
  feed: open.people.feed.handler(async ({ context, input }) =>
    loadProfileFeed(db(), context.viewer, await findByHandle(db(), input.handle), input.tab, {
      cursor: input.cursor,
      timeZone: context.timeZone,
    }),
  ),
  follow: signedIn.people.follow.handler(({ context, input }) =>
    setFollow(db(), context.viewer, input.id, input.on),
  ),
  notify: signedIn.people.notify.handler(({ context, input }) =>
    setNotified(db(), context.viewer, input.id, input.on),
  ),
  mute: signedIn.people.mute.handler(({ context, input }) =>
    setMute(db(), context.viewer, input.id, input.on),
  ),
  block: signedIn.people.block.handler(({ context, input }) =>
    setBlock(db(), context.viewer, input.id, input.on),
  ),
  connections: open.people.connections.handler(async ({ context, input }) =>
    listConnections(
      db(),
      context.viewer,
      await findByHandle(db(), input.handle),
      input.what,
      input.cursor,
    ),
  ),
  suggested: open.people.suggested.handler(({ context }) => suggestPeople(db(), context.viewer)),
  find: signedIn.people.find.handler(({ context, input }) =>
    findPeople(db(), context.viewer, input.q),
  ),
  report: signedIn.people.report.handler(async ({ context, input }) => {
    await reportPerson(db(), context.viewer, input.id, input.reason);
    return done;
  }),
};
