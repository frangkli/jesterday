import type { FeedRow, Person, PlainPost, Post } from "#/shared/contract.ts";

/** Things as the API sends them, for tests in the browser. */
export const person = (handle: string): Person => ({
  id: handle.padEnd(16, "0"),
  handle,
  name: handle,
  avatar: null,
});

export function plainPost(id: string, over: Partial<PlainPost> = {}): PlainPost {
  const parts = over.parts ?? [{ text: id, media: [], poll: null, link: null }];
  return {
    id,
    author: person("ada"),
    kind: "post",
    parts,
    partCount: parts.length,
    writtenAt: "2026-11-23T12:00:00.000Z",
    dueAt: "2026-12-23T12:00:00.000Z",
    publishedAt: "2026-12-23T12:00:00.000Z",
    replyTo: null,
    replyPolicy: "everyone",
    canReply: true,
    sensitive: false,
    tagged: [],
    counts: { replies: 0, reposts: 0, quotes: 0, likes: 4, saves: 0, views: 0 },
    mine: { liked: false, saved: false, repost: null, pinned: false, muted: false },
    ...over,
  };
}

export const post = (id: string, over: Partial<Post> = {}): Post => ({
  ...plainPost(id, over),
  quote: null,
  ...over,
});

export const row = (
  shown: Post,
  over: Partial<Extract<FeedRow, { kind: "post" }>> = {},
): Extract<FeedRow, { kind: "post" }> => ({
  kind: "post",
  key: shown.id,
  post: shown,
  repostedBy: null,
  pinned: false,
  parent: null,
  reply: null,
  ...over,
});
