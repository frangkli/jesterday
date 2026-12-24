import { db } from "../db.ts";
import {
  allLists,
  createList,
  followList,
  getList,
  listPeople,
  pinList,
  removeList,
  setMember,
  updateList,
} from "../people/lists.ts";
import { open, signedIn } from "./base.ts";

export const lists = {
  all: signedIn.lists.all.handler(({ context, input }) =>
    allLists(db(), context.viewer, input.personId),
  ),
  get: open.lists.get.handler(({ context, input }) => getList(db(), context.viewer, input.id)),
  create: signedIn.lists.create.handler(({ context, input }) =>
    createList(db(), context.viewer, input),
  ),
  update: signedIn.lists.update.handler(({ context, input }) =>
    updateList(db(), context.viewer, input),
  ),
  remove: signedIn.lists.remove.handler(async ({ context, input }) => {
    await removeList(db(), context.viewer, input.id);
    return { ok: true };
  }),
  people: open.lists.people.handler(({ context, input }) =>
    listPeople(db(), context.viewer, input.id, input.what, input.cursor),
  ),
  setMember: signedIn.lists.setMember.handler(async ({ context, input }) => {
    await setMember(db(), context.viewer, input.id, input.personId, input.on);
    return { ok: true };
  }),
  follow: signedIn.lists.follow.handler(async ({ context, input }) => {
    await followList(db(), context.viewer, input.id, input.on);
    return { ok: true };
  }),
  pin: signedIn.lists.pin.handler(async ({ context, input }) => {
    await pinList(db(), context.viewer, input.id, input.on);
    return { ok: true };
  }),
};
