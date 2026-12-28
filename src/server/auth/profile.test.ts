import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

import { newId } from "#/shared/id.ts";

import { createWorld, inDays, type World } from "../../../test/world.ts";
import { cleanUp } from "../media/clean-up.ts";
import { storage } from "../media/storage.ts";

let world: World;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.end());

test("the numbers beside the menu are your own", async () => {
  const [ann, bob] = [await world.person("ann"), await world.person("bob")];
  await world.post(ann, { waiting: true });
  const post = await world.post(ann);
  await world.as(bob).posts.like({ id: post, on: true });
  expect(await world.as(ann).me.get()).toMatchObject({
    person: { handle: "ann", relation: null },
    unread: 1,
    scheduled: 1,
  });
  expect(await world.as(bob).me.get()).toMatchObject({ unread: 0, scheduled: 0 });
  expect(await world.as(null).me.get()).toMatchObject({ person: null, setup: null, unread: 0 });
});

test("a profile changes only where asked", async () => {
  const api = world.as(await world.person("carol"));
  await api.me.update({ name: "Carol", bio: "One\n\u202ETwo  words\n", location: "Here" });
  expect(await api.me.update({ website: "example.org/me/" })).toMatchObject({
    name: "Carol",
    bio: "One\nTwo words",
    location: "Here",
    website: "https://example.org/me",
  });
  for (const website of ["javascript:alert(1)", "nonsense", "https://a:b@example.org"])
    await expect(api.me.update({ website })).rejects.toThrow("doesn’t look right");
  await expect(api.me.update({ name: "\u200B" })).rejects.toThrow("Enter a name");
  expect(await api.me.update({ website: "" })).toMatchObject({ website: "", name: "Carol" });
});

test("handles belong to one person, whatever the capitals", async () => {
  await world.person("Dave");
  const api = world.as(await world.person("erin"));
  expect(await api.me.handle({ handle: "DAVE" })).toEqual({ problem: "taken" });
  expect(await api.me.handle({ handle: "Erin" })).toEqual({ problem: null });
  expect(await api.me.handle({ handle: "settings" })).toEqual({ problem: "reserved" });
  await expect(api.me.update({ handle: "dave" })).rejects.toMatchObject({ code: "HANDLE_TAKEN" });
  expect(await api.me.update({ handle: "Erin" })).toMatchObject({ handle: "Erin" });
});

test("a new photo takes the place of the old one", async () => {
  const [me, other] = [await world.person("frida"), await world.person("gus")];
  const api = world.as(me);
  const [first, second, theirs] = [
    await world.upload(me),
    await world.upload(me),
    await world.upload(other),
  ];
  expect(await api.me.update({ avatarId: first.id })).toMatchObject({
    avatar: `/media/${first.key}`,
  });
  await expect(api.me.update({ avatarId: theirs.id })).rejects.toThrow("missing");
  const { id: failed } = await world.upload(me, "image", false);
  await expect(api.me.update({ avatarId: failed })).rejects.toThrow("missing");
  expect(await storage().has(first.key)).toBe(true);
  await api.me.update({ avatarId: second.id, name: "Frida" });
  expect(await storage().has(first.key)).toBe(false);
  expect(await api.me.update({ avatarId: null })).toMatchObject({ avatar: null, name: "Frida" });
  expect(await storage().has(second.key)).toBe(false);
});

test("lists show the small copy of a photo, and a banner has none", async () => {
  const me = await world.person("gina");
  const api = world.as(me);
  const withCopy = async () => {
    const [photo, small] = [await world.upload(me), await world.upload(me)];
    await world.db.deleteFrom("media").where("id", "=", small.id).execute();
    await world.db
      .updateTable("media")
      .set({ smallKey: small.key })
      .where("id", "=", photo.id)
      .execute();
    return { id: photo.id, key: photo.key, smallKey: small.key };
  };
  const [face, banner] = [await withCopy(), await withCopy()];
  const profile = await api.me.update({ avatarId: face.id, bannerId: banner.id });
  expect(profile).toMatchObject({
    avatar: `/media/${face.smallKey}`,
    photo: `/media/${face.key}`,
    banner: `/media/${banner.key}`,
  });
  const kept = () =>
    Promise.all(
      [face.key, face.smallKey, banner.key, banner.smallKey].map((key) => storage().has(key)),
    );
  expect(await kept()).toEqual([true, true, true, false]);
  await api.me.update({ avatarId: null, bannerId: null });
  expect(await kept()).toEqual([false, false, false, false]);
});

test("leaving takes your posts and leaves right numbers behind", async () => {
  const [ann, leaver] = [await world.person("hanna"), await world.person("ivo")];
  const [hers, his] = [await world.post(ann), await world.post(leaver)];
  const [annApi, api] = [world.as(ann), world.as(leaver)];
  await api.posts.like({ id: hers, on: true });
  await api.people.follow({ id: ann, on: true });
  await world.post(leaver, { parentId: hers, rootId: hers });
  await annApi.posts.like({ id: his, on: true });
  await expect(api.me.remove({ handle: "hanna" })).rejects.toThrow("Type your handle");
  await api.me.remove({ handle: "Ivo" });
  await world.expectRightCounts();
  expect(await annApi.people.get({ handle: "hanna" })).toMatchObject({ followers: 0 });
  await expect(annApi.people.get({ handle: "ivo" })).rejects.toMatchObject({ status: 404 });
  expect(await api.me.get()).toMatchObject({ person: null });
});

test("leaving works while photos can’t be deleted, and they go later, also those that waited", async () => {
  const leaver = await world.person("jana");
  const api = world.as(leaver);
  const [face, photo] = [await world.upload(leaver), await world.upload(leaver)];
  await api.me.update({ avatarId: face.id });
  const parts = [{ text: "", media: [{ id: photo.id }] }];
  await api.posts.schedule({ id: newId(), parts, dueAt: inDays(30) });

  const error = vi.spyOn(console, "error").mockReturnValue();
  const remove = vi.spyOn(storage(), "remove").mockRejectedValue(new Error("The bucket is away"));
  await api.me.remove({ handle: "jana" });
  await cleanUp(world.db);
  expect(error).toHaveBeenCalledTimes(2);
  error.mockRestore();
  remove.mockRestore();
  const kept = () => Promise.all([face, photo].map(({ key }) => storage().has(key)));
  expect(await kept()).toEqual([true, true]);
  await cleanUp(world.db);
  expect(await kept()).toEqual([false, false]);
});
