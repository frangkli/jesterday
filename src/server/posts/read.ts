import { ORPCError } from "@orpc/server";
import { sql } from "kysely";

import type {
  Counts,
  Gone,
  LinkCard,
  Media,
  Person,
  PlainPost,
  Poll,
  Post,
} from "#/shared/contract.ts";

import type { Database } from "../db.ts";
import { notFound } from "../errors.ts";
import { mediaUrl } from "../media/url.ts";
import { loadPeople, notBlocked, type Viewer } from "../people/read.ts";
import { cardKey, type StoredMedia, type StoredPart } from "./parts.ts";

export const isGone = (post: Post | PlainPost | Gone): post is Gone => "gone" in post;

/** How much of a thread a list shows. Its own page has the rest. */
const PARTS_IN_LISTS = 3;

const COUNTS = ["replies", "reposts", "quotes", "likes", "saves", "views"] as const;

const isBlocked = (viewer: Viewer) => sql<boolean>`(NOT ${notBlocked(viewer, "posts.authorId")})`;

/** Every column a post is drawn from, and what the viewer may do with it. */
function selectPosts(db: Database, viewer: Viewer, ids: readonly string[], isWhole: boolean) {
  const me = viewer ?? "";
  return (
    db
      .selectFrom("posts")
      // Who may answer a reply is up to whoever started the conversation.
      .leftJoin("posts as root", "root.id", "posts.rootId")
      .leftJoin("posts as parent", "parent.id", "posts.parentId")
      .leftJoin("posts as repost", (join) =>
        join
          .onRef("repost.repostOfId", "=", "posts.id")
          .on("repost.authorId", "=", me)
          .on("repost.deletedAt", "is", null),
      )
      .select([
        "posts.id",
        "posts.authorId",
        "posts.kind",
        "posts.parentId",
        "posts.rootId",
        "posts.quoteId",
        "posts.sensitive",
        "posts.hiddenReply",
        "posts.writtenAt",
        "posts.dueAt",
        "posts.publishedAt",
        "posts.deletedAt",
        "posts.pollClosesAt",
        ...COUNTS.map((count) => `posts.${count}` as const),
        "parent.authorId as parentAuthorId",
        "repost.id as repostId",
        "repost.dueAt as repostDueAt",
        "repost.publishedAt as repostPublishedAt",
      ])
      .select((eb) => [
        sql<StoredPart[]>`CASE WHEN ${isWhole} THEN posts.parts
          ELSE jsonb_path_query_array(posts.parts, ${`$[0 to ${PARTS_IN_LISTS - 1}]`}::jsonpath)
        END`.as("parts"),
        sql<number>`jsonb_array_length(posts.parts)`.as("partCount"),
        eb.fn.coalesce("root.replyPolicy", "posts.replyPolicy").as("replyPolicy"),
        isBlocked(viewer).as("blocked"),
        sql<boolean>`EXISTS (SELECT FROM likes WHERE post_id = posts.id AND user_id = ${me})`.as(
          "liked",
        ),
        sql<boolean>`EXISTS (SELECT FROM saves WHERE post_id = posts.id AND user_id = ${me})`.as(
          "saved",
        ),
        sql<boolean>`EXISTS (SELECT FROM users WHERE id = ${me} AND pinned_post_id = posts.id)`.as(
          "pinned",
        ),
        sql<boolean>`EXISTS (
          SELECT FROM muted_conversations
          WHERE user_id = ${me} AND root_id = coalesce(posts.root_id, posts.id)
        )`.as("muted"),
        sql<boolean>`EXISTS (
          SELECT FROM follows
          WHERE follower_id = coalesce(root.author_id, posts.author_id) AND followed_id = ${me}
        )`.as("followed"),
        sql<boolean>`EXISTS (
          SELECT FROM post_people
          WHERE post_id = coalesce(posts.root_id, posts.id) AND user_id = ${me} AND how = 'mention'
        )`.as("mentioned"),
        sql<boolean>`coalesce(root.author_id, posts.author_id) = ${me}`.as("startedIt"),
        sql<string[]>`ARRAY(
          SELECT user_id FROM post_people WHERE post_id = posts.id AND how = 'tag' ORDER BY user_id
        )`.as("tagged"),
      ])
      .where("posts.id", "in", ids)
      .where("posts.kind", "<>", "repost")
      // `whyHidden` below says the same. Here it keeps the time of an answer from telling anything:
      // looking up what a waiting post quotes took longer than finding nothing.
      .where((eb) =>
        eb.or([eb("posts.publishedAt", "is not", null), eb("posts.authorId", "=", me)]),
      )
      .execute()
  );
}

type Row = Awaited<ReturnType<typeof selectPosts>>[number];
type Visibility = Pick<Row, "authorId" | "publishedAt" | "deletedAt" | "blocked">;

/** The one place that decides whether someone may see a post. Null means yes. */
function whyHidden(row: Visibility | undefined, viewer: Viewer): Gone["gone"] | null {
  // Waiting posts are "missing" to everyone else, exactly like an address that never existed.
  if (!row || (row.publishedAt === null && (row.deletedAt || row.authorId !== viewer)))
    return "missing";
  if (row.deletedAt) return "deleted";
  return row.blocked ? "blocked" : null;
}

export const toMedia = (stored: StoredMedia): Media => ({
  id: stored.id,
  kind: stored.kind,
  url: mediaUrl(stored.key),
  small: stored.kind === "image" ? mediaUrl(stored.smallKey ?? stored.key) : mediaUrl(stored.key),
  poster: stored.kind === "image" ? null : mediaUrl(stored.smallKey),
  width: stored.width,
  height: stored.height,
  seconds: stored.seconds,
  alt: stored.alt,
  color: stored.color,
});

export const countsOf = ({ replies, reposts, quotes, likes, saves, views }: Counts): Counts => ({
  replies,
  reposts,
  quotes,
  likes,
  saves,
  views,
});

type Votes = Map<string, { choice: number | null; votes: number[] }>;

async function loadVotes(db: Database, viewer: Viewer, ids: string[]): Promise<Votes> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .selectFrom("pollVotes")
    .select(["postId", "choice"])
    .select([
      sql<number>`count(*)::int`.as("votes"),
      sql<boolean>`bool_or(user_id = ${viewer ?? ""})`.as("mine"),
    ])
    .where("postId", "in", ids)
    .groupBy(["postId", "choice"])
    .execute();
  const found: Votes = new Map(ids.map((id) => [id, { choice: null, votes: [] }]));
  for (const { postId, choice, votes, mine } of rows) {
    const poll = found.get(postId)!;
    poll.votes[choice] = votes;
    if (mine) poll.choice = choice;
  }
  return found;
}

function toPoll(
  poll: NonNullable<StoredPart["poll"]>,
  { closesAt, votes, choice, own }: PollState,
): Poll {
  const closed = closesAt !== null && closesAt.getTime() <= Date.now();
  // Counts would sway people who have not voted yet.
  const open = closed || own || choice !== null;
  return {
    options: poll.options.map((label, index) => ({ label, votes: open ? (votes[index] ?? 0) : 0 })),
    total: votes.reduce((sum, count) => sum + (count ?? 0), 0),
    minutes: poll.minutes,
    closesAt: closesAt?.toISOString() ?? null,
    closed,
    choice,
  };
}

interface PollState {
  closesAt: Date | null;
  votes: number[];
  choice: number | null;
  own: boolean;
}

/** Cards by key: the ones that everyone shares, and what the authors had when they wrote. */
async function loadLinks(db: Database, rows: Row[]): Promise<Map<string, LinkCard>> {
  const keys = rows.flatMap(({ authorId, parts }) =>
    parts.flatMap(({ link }) => (link ? [link, cardKey(authorId, link)] : [])),
  );
  if (keys.length === 0) return new Map();
  const cards = await db
    .selectFrom("linkCards")
    .select(["url", "card"])
    .where("url", "in", [...new Set(keys)])
    .where("card", "is not", null)
    .execute();
  return new Map(cards.flatMap(({ url, card }) => (card ? [[url, card]] : [])));
}

/**
 * Posts as this viewer may see them, by id. Every id comes back: a post nobody may see is a `Gone`.
 * Use it for everything that shows a post, so the rules above hold everywhere. Without `isWhole` a
 * long thread has only its first parts, and what it quotes always does.
 */
export async function loadPosts(
  db: Database,
  viewer: Viewer,
  ids: Iterable<string>,
  { isWhole = false }: { isWhole?: boolean } = {},
): Promise<Map<string, Post | Gone>> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map();
  const rows = await selectPosts(db, viewer, wanted, isWhole);
  const quoteIds = rows.flatMap((row) => row.quoteId ?? []);
  const quoted = quoteIds.length > 0 ? await selectPosts(db, viewer, quoteIds, false) : [];

  // What was asked for comes last and wins, in case it is quoted as well.
  const all = [...quoted, ...rows];
  const shown = all.filter((row) => whyHidden(row, viewer) === null);
  const polls = shown.filter((row) => row.parts.some((part) => part.poll));
  const [people, votes, links] = await Promise.all([
    loadPeople(
      db,
      shown.flatMap((row) => [row.authorId, row.parentAuthorId ?? [], row.tagged].flat()),
    ),
    loadVotes(
      db,
      viewer,
      polls.map((row) => row.id),
    ),
    loadLinks(db, shown),
  ]);

  const cardOf = (link: string | null, authorId: string) =>
    link === null ? null : (links.get(link) ?? links.get(cardKey(authorId, link)) ?? null);
  const toPost = (row: Row, author: Person): PlainPost => {
    const own = row.authorId === viewer;
    const isOut = row.publishedAt !== null;
    const poll = votes.get(row.id);
    return {
      id: row.id,
      author,
      kind: row.kind === "reply" ? "reply" : "post",
      parts: row.parts.map((part) => ({
        text: part.text,
        media: part.media.map(toMedia),
        poll:
          part.poll && poll
            ? toPoll(part.poll, { closesAt: row.pollClosesAt, ...poll, own })
            : null,
        link: cardOf(part.link, row.authorId),
      })),
      partCount: row.partCount,
      writtenAt: row.writtenAt.toISOString(),
      dueAt: row.dueAt.toISOString(),
      publishedAt: row.publishedAt?.toISOString() ?? null,
      replyTo:
        row.parentId && row.rootId
          ? {
              id: row.parentId,
              rootId: row.rootId,
              author: people.get(row.parentAuthorId ?? "") ?? null,
            }
          : null,
      // The database only accepts these three.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      replyPolicy: row.replyPolicy as PlainPost["replyPolicy"],
      canReply:
        viewer !== null &&
        isOut &&
        (own ||
          row.startedIt ||
          row.replyPolicy === "everyone" ||
          row.mentioned ||
          (row.replyPolicy === "following" && row.followed)),
      sensitive: row.sensitive,
      tagged: row.tagged.flatMap((id) => people.get(id) ?? []),
      counts: countsOf(row),
      mine: {
        liked: row.liked,
        saved: row.saved,
        repost:
          row.repostId && row.repostDueAt
            ? {
                id: row.repostId,
                dueAt: row.repostDueAt.toISOString(),
                live: row.repostPublishedAt !== null,
              }
            : null,
        pinned: row.pinned,
        muted: row.muted,
        ...(row.startedIt && !own && { hidReply: row.hiddenReply }),
      },
    };
  };

  const byId = new Map(all.map((row) => [row.id, row]));
  const readOne = (id: string): PlainPost | Gone => {
    const row = byId.get(id);
    const gone = whyHidden(row, viewer);
    if (gone || !row) return { id, gone: gone ?? "missing" };
    const author = people.get(row.authorId);
    // Whoever deletes their account at this moment is gone before their name is read.
    return author ? toPost(row, author) : { id, gone: "missing" };
  };
  const found = new Map<string, Post | Gone>();
  for (const id of wanted) {
    const post = readOne(id);
    const quoteId = byId.get(id)?.quoteId;
    found.set(id, "gone" in post ? post : { ...post, quote: quoteId ? readOne(quoteId) : null });
  }
  return found;
}

const ERRORS = {
  missing: () => notFound("This post"),
  deleted: () => new ORPCError("DELETED", { status: 410, message: "This post was deleted." }),
  blocked: () => new ORPCError("BLOCKED", { status: 403, message: "You can’t see this post." }),
};

/** One post with all its parts, or an error if this viewer may not see it. */
export async function requirePost(db: Database, viewer: Viewer, id: string): Promise<Post> {
  const post = (await loadPosts(db, viewer, [id], { isWhole: true })).get(id)!;
  if (isGone(post)) throw ERRORS[post.gone]();
  return post;
}

/** What a post is, without what it says. Fails like `requirePost`. */
export async function findPost(db: Database, viewer: Viewer, id: string) {
  return visible(await selectPost(db, viewer, id).executeTakeFirst(), viewer);
}

/** For what stays when a post was deleted, such as its replies. Fails if it can't be seen otherwise. */
export async function findPostOrNote(db: Database, viewer: Viewer, id: string) {
  const row = await selectPost(db, viewer, id).executeTakeFirst();
  return row && whyHidden(row, viewer) === "deleted" ? row : visible(row, viewer);
}

/**
 * For acting on a post, which has to be out for that. It stays as it is until your transaction
 * ends. To avoid deadlocks, lock newer posts before older ones, and posts before people.
 */
export async function lockPost(tx: Database, viewer: string, id: string) {
  const out = selectPost(tx, viewer, id).where("publishedAt", "is not", null);
  return visible(await out.forNoKeyUpdate().executeTakeFirst(), viewer);
}

const selectPost = (db: Database, viewer: Viewer, id: string) =>
  db
    .selectFrom("posts")
    .select(["id", "authorId", "kind", "rootId", "publishedAt", "deletedAt", ...COUNTS])
    .select(isBlocked(viewer).as("blocked"))
    .where("id", "=", id)
    .where("kind", "<>", "repost");

function visible<Found extends Visibility>(row: Found | undefined, viewer: Viewer): Found {
  const gone = whyHidden(row, viewer);
  if (gone || !row) throw ERRORS[gone ?? "missing"]();
  return row;
}
