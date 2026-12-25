import { traverseContractProcedures } from "@orpc/server";

import { contract } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";

import { inDays } from "./world.ts";

/** Every route by name, such as "posts.get", with its method. */
export function allRoutes() {
  const routes = new Map<string, string>();
  traverseContractProcedures({ router: contract, path: [] }, ({ contract: route, path }) => {
    routes.set(path.join("."), route["~orpc"].route.method!);
  });
  return routes;
}

/** Calls a route by its name. */
export function call(api: unknown, route: string, input: unknown): Promise<unknown> {
  let found = api;
  // The types can't follow a name, and the tests give every name its own input.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  for (const step of route.split(".")) found = (found as Record<string, unknown>)[step];
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return (found as (input: unknown) => Promise<unknown>)(input);
}

interface About {
  /** Someone else, with a post and a poll that are out. */
  person: { id: string; handle: string };
  post: string;
  poll: string;
  /** What belongs to whoever asks. The answer is someone else's, in a conversation of theirs. */
  me: { handle: string; post: string; answer: string; list: string; draft: string };
  uploads: string[];
}

const AT = "2026-12-01T00:00:00.000000Z";
const cursor = `${AT}|0000000000000000`;

/** An input for every route but `live`, in an order in which all of them work. */
export function goodInputs({ person, post, poll, me, uploads }: About): Record<string, unknown> {
  const [own, list, draft, reply] = [newId(), newId(), newId(), newId()];
  const { id, handle } = person;
  const [first, second, third, fourth] = uploads;
  const dueAt = inDays(30);
  return {
    "me.get": undefined,
    "me.handle": { handle: "someone_new" },
    "me.update": {
      name: "Me",
      handle: me.handle,
      bio: "Hi",
      location: "Here",
      website: "example.com",
      avatarId: first,
      bannerId: second,
    },
    "me.muted": { cursor },
    "me.blocked": { cursor },
    "me.words": undefined,
    "me.setWord": { word: "spoiler", on: true },
    "feeds.list": { name: "for-you", cursor: `${AT}|${cursor}` },
    "feeds.fresh": { name: "following", since: inDays(-30) },
    "drafts.save": {
      id: draft,
      body: {
        parts: [
          {
            text: "Hm",
            media: [
              {
                id: third,
                kind: "image",
                url: "/media/a",
                small: "/media/a",
                poster: null,
                width: 1,
                height: 1,
                seconds: null,
                alt: "A cat",
                color: null,
              },
            ],
            poll: { options: ["Yes", "No"], minutes: 5 },
          },
        ],
        dueAt,
        quoteId: post,
        replyPolicy: "everyone",
        sensitive: false,
        tagged: [{ id, handle, name: "Someone", avatar: null }],
      },
    },
    "drafts.list": undefined,
    "drafts.remove": { id: me.draft },
    "posts.schedule": {
      id: own,
      parts: [
        {
          text: `Hello @${handle} #hello https://example.com`,
          media: [{ id: third, alt: "A cat" }],
        },
        { text: "Which?", poll: { options: ["Yes", "No"], minutes: 5 } },
      ],
      dueAt,
      quoteId: post,
      tagged: [id],
      draftId: draft,
    },
    "posts.reply": { postId: post, id: reply, text: "Hi", media: [{ id: fourth, alt: "A cat" }] },
    "posts.get": { id: post },
    "posts.replies": { id: post, sort: "relevant", cursor: `${AT}|12:0000000000000000` },
    "posts.like": { id: post, on: true },
    "posts.save": { id: post, on: true },
    "posts.vote": { id: poll, choice: 0 },
    "posts.repost": { postId: post, id: newId(), dueAt },
    "posts.unrepost": { postId: post },
    "posts.pin": { id: me.post, on: true },
    "posts.policy": { id: me.post, replyPolicy: "following" },
    "posts.hide": { id: post, on: true },
    "posts.hideReply": { id: me.answer, on: true },
    "posts.mute": { id: post, on: true },
    "posts.seen": { ids: [post] },
    "posts.untag": { id: post },
    "posts.people": { id: post, what: "reposts", cursor },
    "posts.quotes": { id: post, cursor },
    "posts.report": { id: post, reason: "spam" },
    "posts.saved": { cursor },
    "posts.remove": { id: me.post },
    "scheduled.list": undefined,
    "people.get": { handle },
    "people.feed": { handle, tab: "posts", cursor },
    "people.follow": { id, on: true },
    "people.notify": { id, on: true },
    "people.mute": { id, on: false },
    "people.block": { id, on: false },
    "people.connections": { handle, what: "followers", cursor },
    "people.suggested": undefined,
    "people.find": { q: handle },
    "people.report": { id, reason: "spam" },
    "search.posts": { q: "hello", sort: "top", cursor },
    "search.people": { q: handle, match: "exact", cursor: "0" },
    "search.trends": undefined,
    "search.tags": { q: "bread" },
    "notifications.list": { tab: "all", cursor },
    "notifications.fresh": { tab: "mentions", since: inDays(-30) },
    "notifications.seen": undefined,
    "lists.create": { id: list, name: "Friends", description: "Mine", private: false },
    "lists.update": { id: me.list, name: "Friends", description: "Mine", private: false },
    "lists.all": { personId: id },
    "lists.joined": undefined,
    "lists.get": { id: me.list },
    "lists.setMember": { id: me.list, personId: id, on: true },
    "lists.people": { id: me.list, what: "members", cursor },
    "lists.follow": { id: me.list, on: true },
    "lists.pin": { id: me.list, on: true },
    "lists.order": { ids: [me.list] },
    "lists.remove": { id: me.list },
    "media.start": {
      kind: "image",
      type: "image/webp",
      bytes: 9,
      width: 9,
      height: 9,
      seconds: null,
      color: "#ffffff",
      smallBytes: 9,
      smallType: "image/webp",
    },
    "media.gif": {
      url: "https://static.klipy.com/a.mp4",
      still: "https://static.klipy.com/a.jpg",
      width: 9,
      height: 9,
    },
    "media.link": { url: "https://example.com/a" },
    // These two come last. The first is for someone who has no profile, and says so.
    "me.setup": { handle: "someone_new", name: "Someone", bio: "Hi", avatarId: null },
    "me.remove": { handle: me.handle },
  };
}
