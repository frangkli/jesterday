import { eventIterator, oc } from "@orpc/contract";
import * as z from "zod/mini";

import { ID_PATTERN } from "./id.ts";
import { HANDLE_PATTERN, LIMITS } from "./limits.ts";
import { MAX_TEXT_UNITS } from "./text.ts";

/**
 * Everything a client may ask for. Phones keep old versions for months, so in v1 only add:
 * new routes, new optional inputs, new output fields. Never rename, remove or tighten. A test compares
 * it with test/api.json, and `vp run api` adds what is new there.
 * JSON types only, with dates as ISO strings, so what is on the wire is what the types say.
 *
 * Some answers are about days, such as "deleted something that was supposed to be posted today". Those
 * are days where the reader is: their time zone comes in the `x-time-zone` header, or for the website
 * in the `time-zone` cookie, as a name like `America/Los_Angeles`. Without one they are days in UTC.
 */
const Id = z.string().check(z.regex(ID_PATTERN));
const When = z.iso.datetime({ offset: true });
const Handle = z.string().check(z.regex(HANDLE_PATTERN));
const Text = z.string().check(z.maxLength(MAX_TEXT_UNITS));
const text = (max: number) => z.string().check(z.trim(), z.maxLength(max));
/** Opaque, so the server can change what is inside it. */
const Cursor = z.optional(z.string().check(z.maxLength(200)));
const Switch = z.object({ on: z.boolean() });

/* People */

const Person = z.object({
  id: Id,
  handle: z.string(),
  name: z.string(),
  avatar: z.nullable(z.string()),
  /** So that a profile can be drawn in its real shape before it is here. */
  hasBanner: z.optional(z.boolean()),
});
export type Person = z.infer<typeof Person>;

/** How the viewer and this person stand. Null when signed out, and for yourself. */
const Relation = z.object({
  following: z.boolean(),
  /** You are told when they post, which only someone who follows them can be. */
  notified: z.boolean(),
  followsYou: z.boolean(),
  muting: z.boolean(),
  blocking: z.boolean(),
  blockedBy: z.boolean(),
});
export type Relation = z.infer<typeof Relation>;

const PersonCard = z.extend(Person, {
  bio: z.string(),
  followers: z.int(),
  following: z.int(),
  relation: z.nullable(Relation),
});
export type PersonCard = z.infer<typeof PersonCard>;

const Profile = z.extend(PersonCard, {
  /** In its full size. `avatar` may be a small copy. */
  photo: z.nullable(z.string()),
  banner: z.nullable(z.string()),
  location: z.string(),
  website: z.string(),
  joinedAt: When,
  /** Posts that have gone out. Never counts what is waiting, except for yourself in `waiting`. */
  posts: z.int(),
  waiting: z.nullable(z.object({ count: z.int(), nextAt: z.nullable(When) })),
  /** Up to three people you follow who follow this person, and how many there are. */
  known: z.object({ people: z.array(Person), total: z.int() }),
});
export type Profile = z.infer<typeof Profile>;

/* Posts */

const Media = z.object({
  id: z.string(),
  kind: z.enum(["image", "gif", "video"]),
  url: z.string(),
  /** A smaller copy for feeds. The same as `url` when there is none. */
  small: z.string(),
  poster: z.nullable(z.string()),
  width: z.int(),
  height: z.int(),
  seconds: z.nullable(z.number()),
  alt: z.string(),
  /** Average colour, shown while the file loads. */
  color: z.nullable(z.string()),
});
export type Media = z.infer<typeof Media>;

const Poll = z.object({
  /** Votes are all 0 until the viewer has voted, the poll has closed, or it is their own. */
  options: z.array(z.object({ label: z.string(), votes: z.int() })),
  total: z.int(),
  minutes: z.int(),
  /** Null until the post goes out, because the clock starts then. */
  closesAt: z.nullable(When),
  closed: z.boolean(),
  choice: z.nullable(z.int()),
});
export type Poll = z.infer<typeof Poll>;

const LinkCard = z.object({
  url: z.string(),
  site: z.string(),
  title: z.string(),
  description: z.string(),
  image: z.nullable(z.string()),
});
export type LinkCard = z.infer<typeof LinkCard>;

/** One post has 1 to 25 parts. More than one is what X calls a thread. */
const Part = z.object({
  text: z.string(),
  media: z.array(Media),
  poll: z.nullable(Poll),
  link: z.nullable(LinkCard),
});
export type Part = z.infer<typeof Part>;

const ReplyPolicy = z.enum(["everyone", "following", "mentioned"]);
export type ReplyPolicy = z.infer<typeof ReplyPolicy>;

const Counts = z.object({
  replies: z.int(),
  reposts: z.int(),
  quotes: z.int(),
  likes: z.int(),
  saves: z.int(),
  views: z.int(),
});
export type Counts = z.infer<typeof Counts>;

/** How the viewer stands with a post. */
const Mine = z.object({
  liked: z.boolean(),
  saved: z.boolean(),
  /** Your own repost of this, waiting or already out. */
  repost: z.nullable(z.object({ id: Id, dueAt: When, live: z.boolean() })),
  pinned: z.boolean(),
  /** You turned off notifications for this conversation. */
  muted: z.boolean(),
  /** Only on a reply by someone else in a conversation you started: whether you hid it. */
  hidReply: z.optional(z.boolean()),
});

/** Stands where a post was, or where the viewer may not look. */
const Gone = z.object({ id: z.string(), gone: z.enum(["deleted", "blocked", "missing"]) });
export type Gone = z.infer<typeof Gone>;

const PlainPost = z.object({
  id: Id,
  author: Person,
  kind: z.enum(["post", "reply"]),
  /**
   * The first three at most, so that a feed stays small. All of them in the `post` of `posts.get`, and
   * in the two media tabs, because any part can have the photo.
   */
  parts: z.array(Part),
  /** How many there are. */
  partCount: z.int(),
  writtenAt: When,
  dueAt: When,
  /** Null while it waits. Only its author ever sees it like that. */
  publishedAt: z.nullable(When),
  /** For a reply: what it answers and the post at the top of the conversation. */
  replyTo: z.nullable(z.object({ id: Id, rootId: Id, author: z.nullable(Person) })),
  replyPolicy: ReplyPolicy,
  canReply: z.boolean(),
  sensitive: z.boolean(),
  tagged: z.array(Person),
  counts: Counts,
  mine: Mine,
});
const Post = z.extend(PlainPost, {
  quote: z.nullable(z.union([PlainPost, Gone])),
});
export type PlainPost = z.infer<typeof PlainPost>;
export type Post = z.infer<typeof Post>;

const PostOrGone = z.union([Post, Gone]);

/* Feeds */

const FeedRow = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("post"),
    /** Unique in a feed, and the same again after a refetch. */
    key: z.string(),
    post: Post,
    repostedBy: z.nullable(Person),
    pinned: z.boolean(),
    /** On a profile's replies: what this answers, shown above it. */
    parent: z.nullable(PostOrGone),
    /** One reply by someone you follow, shown under the post. */
    reply: z.nullable(Post),
  }),
  z.object({
    kind: z.literal("deleted"),
    key: z.string(),
    author: Person,
    what: z.enum(["post", "repost"]),
    /** Several by one person, due the same day, share one row. */
    count: z.int(),
    dueAt: When,
    /** True when people had already seen it. */
    wasLive: z.boolean(),
  }),
]);
export type FeedRow = z.infer<typeof FeedRow>;

const FeedPage = z.object({
  rows: z.array(FeedRow),
  next: z.nullable(z.string()),
  /** Send this to `feeds.fresh` to ask what has gone out since. */
  asOf: When,
});
export type FeedPage = z.infer<typeof FeedPage>;

const page = <Item extends z.ZodMiniType>(item: Item) =>
  z.object({ items: z.array(item), next: z.nullable(z.string()) });

/** `for-you`, `following`, or `list:` and the id of a list. */
const FeedName = z.string().check(z.regex(/^(for-you|following|list:[0-9a-z]{16})$/));

/* Writing */

const NewPart = z.object({
  text: Text,
  media: z._default(z.array(z.object({ id: Id, alt: z._default(text(LIMITS.altLength), "") })), []),
  /** At most one part of a post may have one. */
  poll: z.optional(
    z.nullable(
      z.object({
        options: z
          .array(z.string().check(z.trim(), z.minLength(1), z.maxLength(LIMITS.pollOptionLength)))
          .check(z.minLength(2), z.maxLength(LIMITS.pollOptions)),
        minutes: z.int().check(z.minimum(LIMITS.pollMinutesMin), z.maximum(LIMITS.pollMinutesMax)),
      }),
    ),
  ),
  /** True when the writer closed the preview of a link. */
  noLink: z.optional(z.boolean()),
});
export type NewPart = z.infer<typeof NewPart>;

/** Whatever the composer needs to continue later. The server checks sizes, not whether it can be posted. */
const DraftBody = z.object({
  parts: z.array(
    z.object({
      text: Text,
      media: z.array(Media),
      poll: z.nullable(z.object({ options: z.array(z.string()), minutes: z.int() })),
      noLink: z.optional(z.boolean()),
    }),
  ),
  dueAt: z.nullable(When),
  quoteId: z.nullable(Id),
  replyPolicy: ReplyPolicy,
  sensitive: z.boolean(),
  tagged: z.array(Person),
});
export type DraftBody = z.infer<typeof DraftBody>;
const Draft = z.object({ id: Id, updatedAt: When, body: DraftBody });
export type Draft = z.infer<typeof Draft>;

const ScheduledItem = z.object({
  id: Id,
  what: z.enum(["post", "repost"]),
  writtenAt: When,
  dueAt: When,
  /** Your own post. For a repost, the post it repeats. When that is gone, the repost doesn't go out. */
  post: PostOrGone,
  /** Who wrote what a repost repeats, also when that is gone. */
  originalAuthor: z.optional(Person),
});
export type ScheduledItem = z.infer<typeof ScheduledItem>;

/** A GIF that someone picked from KLIPY. It stays there, because KLIPY allows no copies. */
const NewGif = z.object({
  /** What KLIPY gave as the `mp4` and as the `jpg`, unchanged. */
  url: z.string().check(z.maxLength(2048)),
  still: z.optional(z.nullable(z.string().check(z.maxLength(2048)))),
  width: z.int().check(z.positive(), z.maximum(20_000)),
  height: z.int().check(z.positive(), z.maximum(20_000)),
});

const NewMedia = z.object({
  kind: z.enum(["image", "gif", "video"]),
  type: z.string().check(z.regex(/^(image\/(jpeg|png|webp|gif|avif)|video\/mp4)$/)),
  bytes: z.int().check(z.positive(), z.maximum(LIMITS.videoBytes)),
  width: z.int().check(z.positive(), z.maximum(20_000)),
  height: z.int().check(z.positive(), z.maximum(20_000)),
  seconds: z.optional(z.nullable(z.number())),
  color: z.optional(z.nullable(z.string().check(z.regex(/^#[0-9a-f]{6}$/i)))),
  /** Bytes of the smaller copy of a photo, or of the still picture of a video. */
  smallBytes: z.optional(z.int().check(z.positive(), z.maximum(5 * 1024 * 1024))),
  /** What the smaller copy is. Left out, it is like the photo, and JPEG for a still picture. */
  smallType: z.optional(z.string().check(z.regex(/^image\/(jpeg|png|webp|avif)$/))),
});

/* The rest */

const Me = z.object({
  /** Null when signed out, and when signed in without a finished profile. */
  person: z.nullable(PersonCard),
  /** Set after the first sign-in, with what we could learn from it. */
  setup: z.nullable(
    z.object({ handle: z.string(), name: z.string(), avatar: z.nullable(z.string()) }),
  ),
  unread: z.int(),
  scheduled: z.int(),
  features: z.object({
    /** Real accounts, through Clerk. */
    signIn: z.boolean(),
    /** Public by design: what a client needs to talk to Clerk. Null without `signIn`. */
    clerkKey: z.nullable(z.string()),
    /** Next to a code by email, which there always is. */
    signInWithX: z.boolean(),
    /** Sample people. Only on a developer's machine. */
    local: z.boolean(),
    /** The browser talks to KLIPY itself, so its key is public. Null hides the button. */
    klipyKey: z.nullable(z.string()),
    /** Pages elsewhere, by whoever runs this site. */
    termsUrl: z.nullable(z.string()),
    privacyUrl: z.nullable(z.string()),
  }),
});
export type Me = z.infer<typeof Me>;

const Notification = z.object({
  key: z.string(),
  kind: z.enum([
    "like",
    "repost",
    "follow",
    "reply",
    "mention",
    "quote",
    "tag",
    /** Someone whose posts you asked to be told of. */
    "post",
    "published",
    "poll",
  ]),
  /** Newest first, at most eight. */
  people: z.array(Person),
  total: z.int(),
  post: z.nullable(Post),
  at: When,
  unread: z.boolean(),
});
export type Notification = z.infer<typeof Notification>;

const Trend = z.object({ tag: z.string(), posts: z.int() });
export type Trend = z.infer<typeof Trend>;

const List = z.object({
  id: Id,
  owner: Person,
  name: z.string(),
  description: z.string(),
  private: z.boolean(),
  members: z.int(),
  followers: z.int(),
  /** `member`: someone put you in it. */
  mine: z.object({ following: z.boolean(), pinned: z.boolean(), member: z.boolean() }),
  /** Only when asked about one person: whether they are in it. */
  has: z.nullable(z.boolean()),
});
export type List = z.infer<typeof List>;

const ListFields = z.object({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(LIMITS.listName)),
  description: text(LIMITS.listDescription),
  private: z.boolean(),
});

const ReportReason = z.enum([
  "spam",
  "impersonation",
  "abuse",
  "hate",
  "violence",
  "sexual",
  "self-harm",
  "other",
]);
export type ReportReason = z.infer<typeof ReportReason>;

/**
 * What the server says while a page is open. `resync` means "you may have missed something, fetch
 * again". Clients ignore kinds they do not know.
 */
const LiveEvent = z.object({
  kind: z.enum([
    "resync",
    "published",
    "deleted",
    "counts",
    "reply",
    "inbox",
    "scheduled",
    "mine",
    "profile",
  ]),
  /** The post it is about. For `reply`, the new reply. */
  id: z.optional(z.string()),
  /** For `published` and `deleted`: whose it is. */
  authorId: z.optional(z.string()),
  /**
   * For `published` and `deleted`, when it is a repost: the post it repeats. Feeds know a repost by
   * this and `authorId`, because its own `id` is in none of them.
   */
  repostOf: z.optional(z.string()),
  /** For a repost in `deleted`: when it was due, which is the day its note says. */
  dueAt: z.optional(When),
  /** For `reply`: the post it answers and the top of the conversation. */
  parentId: z.optional(z.string()),
  rootId: z.optional(z.string()),
  /** For `counts`: the posts whose numbers changed, with those that did. */
  posts: z.optional(z.array(z.object({ id: z.string(), counts: z.partial(Counts) }))),
  /** For `mine`: what you did to a post, perhaps on another device. */
  mine: z.optional(z.partial(Mine)),
});
export type LiveEvent = z.infer<typeof LiveEvent>;

const get = (path: `/${string}`) => oc.route({ method: "GET", path });
const put = (path: `/${string}`) => oc.route({ method: "PUT", path });
const post = (path: `/${string}`) => oc.route({ method: "POST", path, successStatus: 201 });
const remove = (path: `/${string}`) => oc.route({ method: "DELETE", path });
const Done = z.object({ ok: z.literal(true) });

const due = {
  TOO_SOON: { status: 422 },
  TOO_FAR: { status: 422 },
} as const;

export const contract = {
  me: {
    get: get("/me").output(Me),
    handle: get("/handles/{handle}")
      .input(z.object({ handle: z.string().check(z.maxLength(40)) }))
      .output(
        z.object({
          problem: z.nullable(z.enum(["short", "long", "characters", "reserved", "taken"])),
        }),
      ),
    setup: post("/me/setup")
      .input(
        z.object({
          handle: Handle,
          name: z.string().check(z.trim(), z.minLength(1), z.maxLength(LIMITS.name)),
          bio: z.optional(text(LIMITS.bio)),
          /** An uploaded photo. Leave out to keep the one from the sign-in. */
          avatarId: z.optional(z.nullable(Id)),
        }),
      )
      .errors({ HANDLE_TAKEN: { status: 409 } })
      .output(PersonCard),
    update: oc
      .route({ method: "PATCH", path: "/me" })
      .input(
        z.object({
          name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(LIMITS.name))),
          handle: z.optional(Handle),
          bio: z.optional(text(LIMITS.bio)),
          location: z.optional(text(LIMITS.location)),
          website: z.optional(text(LIMITS.website)),
          /** An uploaded photo, or null to remove it. */
          avatarId: z.optional(z.nullable(Id)),
          bannerId: z.optional(z.nullable(Id)),
        }),
      )
      .errors({ HANDLE_TAKEN: { status: 409 } })
      .output(Profile),
    remove: remove("/me")
      .input(z.object({ handle: z.string() }))
      .output(Done),
    muted: get("/me/muted")
      .input(z.object({ cursor: Cursor }))
      .output(page(PersonCard)),
    blocked: get("/me/blocked")
      .input(z.object({ cursor: Cursor }))
      .output(page(PersonCard)),
    words: get("/me/muted-words").output(z.array(z.string())),
    setWord: put("/me/muted-words")
      .input(
        z.object({
          word: z.string().check(z.trim(), z.minLength(1), z.maxLength(LIMITS.mutedWord)),
          on: z.boolean(),
        }),
      )
      .output(z.array(z.string())),
  },

  feeds: {
    list: get("/feeds/{name}")
      .input(
        z.object({
          name: FeedName,
          cursor: Cursor,
          /** The `asOf` of the feed you have. What `fresh` counted since then comes first. */
          since: z.optional(When),
        }),
      )
      .output(FeedPage),
    /** How many rows are waiting above the feed you have, and whose. Deletions do not count. */
    fresh: get("/feeds/{name}/fresh")
      .input(z.object({ name: FeedName, since: When }))
      .output(z.object({ count: z.int(), people: z.array(Person) })),
  },

  posts: {
    schedule: post("/posts")
      .input(
        z.object({
          id: Id,
          parts: z.array(NewPart).check(z.minLength(1), z.maxLength(LIMITS.partsPerPost)),
          dueAt: When,
          quoteId: z.optional(z.nullable(Id)),
          replyPolicy: z._default(ReplyPolicy, "everyone"),
          sensitive: z._default(z.boolean(), false),
          tagged: z._default(z.array(Id).check(z.maxLength(LIMITS.taggedPeople)), []),
          /** Deleted once the post is saved. */
          draftId: z.optional(z.nullable(Id)),
        }),
      )
      .errors({ ...due, TOO_MANY: { status: 422 } })
      .output(ScheduledItem),
    reply: post("/posts/{postId}/replies")
      .input(
        z.object({
          postId: Id,
          id: Id,
          text: Text,
          media: z._default(
            z.array(z.object({ id: Id, alt: z._default(text(LIMITS.altLength), "") })),
            [],
          ),
          noLink: z.optional(z.boolean()),
          sensitive: z._default(z.boolean(), false),
        }),
      )
      .output(Post),
    get: get("/posts/{id}")
      .input(z.object({ id: Id }))
      /** Anything else you may not see is NOT_FOUND, and so is a post that never existed. */
      .errors({ DELETED: { status: 410 }, BLOCKED: { status: 403 } })
      /** `above` is the conversation leading to it, oldest first. */
      .output(z.object({ post: Post, above: z.array(PostOrGone) })),
    replies: get("/posts/{id}/replies")
      .input(
        z.object({
          id: Id,
          sort: z._default(z.enum(["relevant", "recent", "likes"]), "relevant"),
          /** The ones that whoever started the conversation hid, instead of the others. */
          only: z.optional(z.enum(["hidden"])),
          cursor: Cursor,
        }),
      )
      /**
       * `below` continues a reply in place: usually the author answering. `more` is how many are left.
       * A deleted reply keeps its place while there are answers under it, and `below` starts with one
       * of them. This route still answers for a deleted post, so the rest can be read as well.
       */
      .output(
        z.extend(page(z.object({ post: PostOrGone, below: z.array(Post), more: z.int() })), {
          /** On the last page: how many were hidden by whoever started the conversation. */
          hidden: z.int(),
        }),
      ),
    remove: remove("/posts/{id}")
      .input(z.object({ id: Id }))
      .output(Done),
    like: put("/posts/{id}/like")
      .input(z.extend(Switch, { id: Id }))
      .output(Counts),
    save: put("/posts/{id}/saved")
      .input(z.extend(Switch, { id: Id }))
      .output(Counts),
    vote: put("/posts/{id}/vote")
      .input(z.object({ id: Id, choice: z.int().check(z.minimum(0), z.maximum(3)) }))
      .errors({ CLOSED: { status: 409 } })
      .output(Poll),
    repost: post("/posts/{postId}/repost")
      .input(z.object({ postId: Id, id: Id, dueAt: When }))
      .errors({ ...due, TOO_MANY: { status: 422 } })
      .output(ScheduledItem),
    unrepost: remove("/posts/{postId}/repost")
      .input(z.object({ postId: Id }))
      .output(Done),
    pin: put("/posts/{id}/pinned")
      .input(z.extend(Switch, { id: Id }))
      .output(Done),
    policy: put("/posts/{id}/reply-policy")
      .input(z.object({ id: Id, replyPolicy: ReplyPolicy }))
      .output(Done),
    /** "Not interested": folds it away for you only. */
    hide: put("/posts/{id}/hidden")
      .input(z.extend(Switch, { id: Id }))
      .output(Done),
    /** Hides a reply in a conversation you started, from everyone who doesn't ask for it. */
    hideReply: put("/posts/{id}/hidden-reply")
      .input(z.extend(Switch, { id: Id }))
      .output(Done),
    mute: put("/posts/{id}/muted")
      .input(z.extend(Switch, { id: Id }))
      .output(Done),
    seen: post("/views")
      .input(z.object({ ids: z.array(Id).check(z.maxLength(100)) }))
      .output(Done),
    /** Takes you out of the people tagged in it. */
    untag: remove("/posts/{id}/tagged/me")
      .input(z.object({ id: Id }))
      .output(Done),
    /** Who liked it is only for its author. */
    people: get("/posts/{id}/people/{what}")
      .input(z.object({ id: Id, what: z.enum(["likes", "reposts"]), cursor: Cursor }))
      .output(page(PersonCard)),
    quotes: get("/posts/{id}/quotes")
      .input(z.object({ id: Id, cursor: Cursor }))
      .output(FeedPage),
    report: post("/posts/{id}/report")
      .input(z.object({ id: Id, reason: ReportReason }))
      .output(Done),
    saved: get("/saved")
      .input(z.object({ cursor: Cursor }))
      .output(FeedPage),
  },

  scheduled: {
    /** Everything you have waiting, soonest first. */
    list: get("/scheduled").output(z.array(ScheduledItem)),
  },

  drafts: {
    list: get("/drafts").output(z.array(Draft)),
    save: put("/drafts/{id}")
      .input(z.object({ id: Id, body: DraftBody }))
      .output(Draft),
    remove: remove("/drafts/{id}")
      .input(z.object({ id: Id }))
      .output(Done),
  },

  people: {
    get: get("/people/{handle}")
      .input(z.object({ handle: Handle }))
      .output(Profile),
    feed: get("/people/{handle}/feed/{tab}")
      .input(
        z.object({
          handle: Handle,
          /** Likes are private: only your own. */
          tab: z.enum(["posts", "replies", "reposts", "media", "likes"]),
          cursor: Cursor,
        }),
      )
      .output(FeedPage),
    follow: put("/people/{id}/follow")
      .input(z.extend(Switch, { id: Id }))
      .output(Relation),
    /** Whether you are told when they post. */
    notify: put("/people/{id}/notified")
      .input(z.extend(Switch, { id: Id }))
      .output(Relation),
    mute: put("/people/{id}/mute")
      .input(z.extend(Switch, { id: Id }))
      .output(Relation),
    block: put("/people/{id}/block")
      .input(z.extend(Switch, { id: Id }))
      .output(Relation),
    connections: get("/people/{handle}/connections/{what}")
      .input(
        z.object({
          handle: Handle,
          /** `known`: their followers that you follow. */
          what: z.enum(["followers", "following", "known"]),
          cursor: Cursor,
        }),
      )
      .output(page(PersonCard)),
    suggested: get("/suggested").output(z.array(PersonCard)),
    /** For `@` while writing, and for picking people. Best match first, at most eight. */
    find: get("/find-people")
      .input(z.object({ q: z.string().check(z.maxLength(50)) }))
      .output(z.array(Person)),
    report: post("/people/{id}/report")
      .input(z.object({ id: Id, reason: ReportReason }))
      .output(Done),
  },

  search: {
    /**
     * Understands "exact words", `-without`, `OR`, `#tag`, `from:handle`, `min_faves:50` for likes,
     * `filter:follows` for people you follow, `filter:media`, and `since:2026-12-01` and
     * `until:2026-12-24` for posts that went out from the first day until before the second.
     * `written:2026-06`, or a day, is for when they were written. Replies are only found with
     * `filter:replies`, or `to:handle` for those to one person.
     */
    posts: get("/search/posts")
      .input(
        z.object({
          q: z.string().check(z.maxLength(200)),
          sort: z._default(z.enum(["top", "latest", "media"]), "top"),
          cursor: Cursor,
        }),
      )
      .output(FeedPage),
    people: get("/search/people")
      .input(
        z.object({
          q: z.string().check(z.maxLength(200)),
          /** `exact` leaves out names that are only written a little like that. */
          match: z._default(z.enum(["close", "exact"]), "close"),
          cursor: Cursor,
        }),
      )
      .output(page(PersonCard)),
    trends: get("/trends").output(z.array(Trend)),
    /**
     * For `#` while writing: tags that start like that, the most used lately first, at most eight.
     * `posts` only counts among the latest thousand uses of all of them.
     */
    tags: get("/find-tags")
      .input(z.object({ q: z.string().check(z.maxLength(50)) }))
      .output(z.array(Trend)),
  },

  notifications: {
    list: get("/notifications")
      .input(z.object({ tab: z._default(z.enum(["all", "mentions"]), "all"), cursor: Cursor }))
      .output(z.extend(page(Notification), { asOf: When })),
    /** How many have come since the list you have, `since` being its `asOf`, and from whom. */
    fresh: get("/notifications/fresh")
      .input(z.object({ tab: z._default(z.enum(["all", "mentions"]), "all"), since: When }))
      .output(z.object({ count: z.int(), people: z.array(Person) })),
    seen: post("/notifications/seen").output(Done),
  },

  lists: {
    /** Yours and the ones you follow, pinned first. `personId` fills in `has`, for your own lists only. */
    all: get("/lists")
      .input(z.object({ personId: z.optional(Id) }))
      .output(z.array(List)),
    /** Those that other people put you in, the latest first. Never a private one. */
    joined: get("/lists/joined").output(z.array(List)),
    get: get("/lists/{id}")
      .input(z.object({ id: Id }))
      .output(List),
    create: post("/lists")
      .input(z.extend(ListFields, { id: Id }))
      .output(List),
    update: oc
      .route({ method: "PATCH", path: "/lists/{id}" })
      .input(z.extend(ListFields, { id: Id }))
      .output(List),
    remove: remove("/lists/{id}")
      .input(z.object({ id: Id }))
      .output(Done),
    people: get("/lists/{id}/people/{what}")
      .input(z.object({ id: Id, what: z.enum(["members", "followers"]), cursor: Cursor }))
      .output(page(PersonCard)),
    /** Its owner may add and remove anyone. You may always remove yourself, and then stay out of it. */
    setMember: put("/lists/{id}/members/{personId}")
      .input(z.extend(Switch, { id: Id, personId: Id }))
      .output(Done),
    follow: put("/lists/{id}/follow")
      .input(z.extend(Switch, { id: Id }))
      .output(Done),
    pin: put("/lists/{id}/pinned")
      .input(z.extend(Switch, { id: Id }))
      .output(Done),
    /** The order of the pinned ones. Ids of others are ignored, and pinned ones left out go last. */
    order: put("/pinned-lists")
      .input(z.object({ ids: z.array(Id).check(z.maxLength(20)) }))
      .output(Done),
  },

  media: {
    /**
     * Files stay out of the API: this hands out addresses and the client sends the bytes there with
     * PUT and the content type it named, within 15 minutes. `putSmall` is for the smaller copy, when
     * `smallBytes` was given.
     */
    start: post("/media")
      .input(NewMedia)
      .output(z.object({ media: Media, put: z.string(), putSmall: z.nullable(z.string()) })),
    /** Turns a GIF from KLIPY into something to post, like an upload that is already done. */
    gif: post("/gifs").input(NewGif).output(Media),
    /** The preview for a link while writing. Null when the page has none. */
    link: get("/link")
      .input(z.object({ url: z.string().check(z.maxLength(2048)) }))
      .output(z.nullable(LinkCard)),
  },

  live: get("/live").output(eventIterator(LiveEvent)),
};

/** For checking drafts that the browser kept, and for test/api.json, which calls these by their name. */
export const shapes = {
  Id,
  When,
  Handle,
  Text,
  Person,
  Relation,
  PersonCard,
  Profile,
  Media,
  Poll,
  LinkCard,
  Part,
  ReplyPolicy,
  Counts,
  Mine,
  Gone,
  PlainPost,
  Post,
  FeedRow,
  FeedPage,
  NewPart,
  DraftBody,
  Draft,
  ScheduledItem,
  NewGif,
  NewMedia,
  Me,
  Notification,
  Trend,
  List,
  ReportReason,
  LiveEvent,
};
