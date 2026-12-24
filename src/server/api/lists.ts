import { db } from "../db.ts";
import {
  createList,
  followList,
  listJoined,
  listPeople,
  loadList,
  loadLists,
  orderPinned,
  pinList,
  removeList,
  setMember,
  updateList,
} from "../people/lists.ts";
import { done, open, signedIn } from "./base.ts";

export const lists = {
  all: signedIn.lists.all.handler(({ context, input }) =>
    loadLists(db(), context.viewer, input.personId),
  ),
  joined: signedIn.lists.joined.handler(({ context }) => listJoined(db(), context.viewer)),
  get: open.lists.get.handler(({ context, input }) => loadList(db(), context.viewer, input.id)),
  create: signedIn.lists.create.handler(({ context, input }) =>
    createList(db(), context.viewer, input),
  ),
  update: signedIn.lists.update.handler(({ context, input }) =>
    updateList(db(), context.viewer, input),
  ),
  remove: signedIn.lists.remove.handler(async ({ context, input }) => {
    await removeList(db(), context.viewer, input.id);
    return done;
  }),
  people: open.lists.people.handler(({ context, input }) =>
    listPeople(db(), context.viewer, input.id, input.what, input.cursor),
  ),
  setMember: signedIn.lists.setMember.handler(async ({ context, input }) => {
    await setMember(db(), context.viewer, input.id, input.personId, input.on);
    return done;
  }),
  follow: signedIn.lists.follow.handler(async ({ context, input }) => {
    await followList(db(), context.viewer, input.id, input.on);
    return done;
  }),
  pin: signedIn.lists.pin.handler(async ({ context, input }) => {
    await pinList(db(), context.viewer, input.id, input.on);
    return done;
  }),
  order: signedIn.lists.order.handler(async ({ context, input }) => {
    await orderPinned(db(), context.viewer, input.ids);
    return done;
  }),
};
