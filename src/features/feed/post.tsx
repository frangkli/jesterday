import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { PersonAvatar, PersonName } from "#/features/people/person-link.tsx";
import type { ShownRow } from "#/lib/cache.ts";
import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatFull, formatLongWait } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { usePending, usePendingRow } from "#/lib/posts.ts";
import type { Gone, LinkCard as Card, Part, PlainPost, Post } from "#/shared/contract.ts";
import { dayPhrase, deletionText } from "#/shared/deletion.ts";
import { parseEntities } from "#/shared/text.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Glide } from "#/ui/glide.tsx";
import { PinIcon, SmallRepostIcon } from "#/ui/icons.tsx";
import { Picture } from "#/ui/picture.tsx";
import { Age, Day } from "#/ui/time.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

import { FoldLine, useFold, useIsSelective } from "./fold.tsx";
import { MediaGrid } from "./media.tsx";
import { PollView } from "./poll.tsx";
import { PostActions } from "./post-actions.tsx";
import { PostText, RichText } from "./post-text.tsx";
import { postLink, Row } from "./row.tsx";
import { plainWords } from "./words.ts";

/** Longer threads end in a link to the rest. */
const PARTS_IN_FEED = 3;

/** What a screen reader says for the whole row. */
const labelOf = ({ author, parts }: PlainPost) => `${author.name}: ${parts[0]?.text ?? ""}`;

/** Name and age on the left. The day it was written on the right, where dates live. */
export function PostHeader({ post }: { post: PlainPost }) {
  const { author, kind, publishedAt, dueAt, writtenAt } = post;
  return (
    <header className="flex items-baseline gap-x-1.5 text-15 max-narrow:flex-wrap">
      <PersonName person={author} data-travels="name" />
      <span className="min-w-0 shrink-[3] truncate text-14 text-ink-3 max-tablet:hidden">
        @{author.handle}
      </span>
      <PostAge post={post} at={publishedAt ?? dueAt} />
      {kind === "post" && (
        <Tooltip
          side="top"
          label={
            <>
              Written <Day at={writtenAt} format={formatFull} />
            </>
          }
        >
          <span className="ml-auto max-w-full shrink-0 pl-2 text-right text-13 text-ink-3 max-narrow:pl-0">
            <Written post={post} />
          </span>
        </Tooltip>
      )}
    </header>
  );
}

/** What this site is about, so it is dark. After a long wait, how long it was says more than the day. */
function Written({ post: { writtenAt, publishedAt, dueAt } }: { post: PlainPost }) {
  const longWait = formatLongWait(new Date(writtenAt), new Date(publishedAt ?? dueAt), useClock());
  return (
    <>
      Written <span className="font-medium text-ink">{longWait ?? <Day at={writtenAt} />}</span>
    </>
  );
}

/** Leads to the post, so there is something to open in a new tab or to copy. */
export function PostAge({ post, at }: { post: PlainPost; at: string }) {
  return (
    <Link
      {...postLink(post)}
      preload={false}
      className="shrink-0 rounded-[3px] text-14 text-ink-3 decoration-ink/30 underline-offset-2 hover:underline"
    >
      <Age at={at} />
    </Link>
  );
}

interface PartBodyProps {
  post: Post;
  part: Part;
  /** Beside an open photo it would be there twice. */
  hasMedia: boolean;
  children?: ReactNode;
}

/** An address at the very end that has a card of its own doesn't need to be read twice. */
function withoutLink({ text, link }: Part) {
  const last = link && parseEntities(text).at(-1);
  return last?.type === "url" && last.end === text.trimEnd().length
    ? text.slice(0, last.start).trimEnd()
    : text;
}

function PartBody({ post, part, hasMedia, children }: PartBodyProps) {
  const { media, poll, link } = part;
  const text = withoutLink(part);
  return (
    <>
      {text && <PostText>{text}</PostText>}
      {hasMedia && media.length > 0 && (
        <MediaGrid media={media} post={post} isCovered={post.sensitive} className="mt-2.5 mb-1.5" />
      )}
      {poll && <PollView post={post} poll={poll} className="mt-2.5 mb-1" />}
      {link && <LinkCard link={link} />}
      {children}
    </>
  );
}

interface PostBodyProps {
  post: Post;
  /** All of its parts, for its own page. */
  isWhole?: boolean;
  hasMedia?: boolean;
}

/** Everything someone wrote. Several parts are held together by a line with a dot at each. */
export function PostBody({ post, isWhole = false, hasMedia = true }: PostBodyProps) {
  const shown = isWhole ? post.parts : post.parts.slice(0, PARTS_IN_FEED);
  const quote = post.quote && <Quote quote={post.quote} />;
  const [only] = shown;
  if (only && post.partCount === 1)
    return (
      <div data-travels="body">
        <PartBody post={post} part={only} hasMedia={hasMedia}>
          {quote}
        </PartBody>
      </div>
    );
  const hasMore = !isWhole && shown.length < post.partCount;
  return (
    <div data-travels="body" className="flex flex-col gap-4">
      {shown.map((part, index) => {
        const isLast = index === shown.length - 1;
        return (
          // Parts never change places, so the position is their name.
          // oxlint-disable-next-line react/no-array-index-key
          <div key={index} className="relative">
            {/* From under the photo, or from the last dot, to the first line of the next part. */}
            {(!isLast || hasMore) && (
              <span
                className={cn(
                  "absolute -bottom-6.75 -left-8.25 w-0.5 bg-ring-strong",
                  index === 0 ? "top-(--line-start,--spacing(6)) rounded-t-full" : "top-2.75",
                )}
              />
            )}
            {index > 0 && (
              <span className="absolute top-2 -left-8.75 size-1.5 rounded-full bg-faint" />
            )}
            <PartBody post={post} part={part} hasMedia={hasMedia}>
              {isLast && !hasMore && quote}
            </PartBody>
          </div>
        );
      })}
      {hasMore && (
        <Link
          {...postLink(post)}
          className="relative self-start rounded-[3px] text-14 text-ink-3 decoration-ink/30 underline-offset-2 hover:underline"
        >
          <span className="absolute top-1.75 -left-8.75 size-1.5 rounded-full bg-faint" />
          Show all {post.partCount} parts
        </Link>
      )}
    </div>
  );
}

const listed = new Intl.ListFormat("en-US");

/** Who is in the photos, or whom a reply answers when that isn't right above it. */
export function People({ words, people }: { words: string; people: PlainPost["tagged"] }) {
  return (
    <p className="text-13 text-ink-3">
      {words}{" "}
      {listed.formatToParts(people.map(({ id }) => id)).map(({ type, value }) => {
        const person = type === "element" && people.find(({ id }) => id === value);
        return person ? (
          <PersonName
            key={value}
            person={person}
            className="font-medium! text-ink-2! hover:text-ink!"
          />
        ) : (
          value
        );
      })}
    </p>
  );
}

const postIn = (row: ShownRow) =>
  row.kind === "deleted" ? undefined : (row.kind === "closed" ? row.was() : row).post;

/**
 * One row of any list of posts. A post can become the note of its deletion, or close. The one that
 * was put away here leaves a line for a moment, with a way back.
 */
export function FeedEntry({ item }: { item: ShownRow }) {
  const row = usePendingRow(item, useIsSelective());
  const postId = postIn(row)?.id ?? "";
  const fold = useFold(postId);
  const value =
    row.kind === "closed" && fold ? ({ kind: "folded", key: row.key, fold } as const) : row;
  return (
    <Glide value={value}>
      {(shown) => (
        <>
          {shown.kind === "post" && <FeedPost row={shown} />}
          {shown.kind === "deleted" && <DeletionLine row={shown} />}
          {shown.kind === "folded" && <FoldLine postId={postId} fold={shown.fold} />}
        </>
      )}
    </Glide>
  );
}

interface FeedPostProps {
  row: Extract<ShownRow, { kind: "post" }>;
}

function FeedPost({ row }: FeedPostProps) {
  const { repostedBy, pinned, parent, reply } = row;
  const post = usePending(row.post);
  const { author, replyTo, tagged } = post;
  const note = repostedBy ? (
    <>
      <PersonName person={repostedBy} className="font-medium! text-ink-3! hover:text-ink-2!" />{" "}
      reposted
    </>
  ) : (
    pinned && "Pinned"
  );
  return (
    <Row post={post} label={labelOf(post)} className={note ? "pt-10 max-tablet:pt-9.5" : undefined}>
      {note && (
        <p className="absolute top-3.5 left-3 flex items-center gap-3 text-13 text-ink-3 max-tablet:left-4">
          <span className="flex w-10 justify-end">
            {repostedBy ? <SmallRepostIcon /> : <PinIcon />}
          </span>
          <span className="min-w-0">{note}</span>
        </p>
      )}
      <PersonAvatar person={author} size={40} className="self-start" data-travels="avatar" />
      <div className="min-w-0 grow">
        <PostHeader post={post} />
        {replyTo?.author && !parent && <People words="Reply to" people={[replyTo.author]} />}
        {parent && <Quote quote={parent} />}
        <PostBody post={post} />
        {tagged.length > 0 && <People words="With" people={tagged} />}
        <PostActions post={post} className="mt-0.5" />
        {reply && <InlineReply reply={reply} />}
      </div>
    </Row>
  );
}

function InlineReply({ reply }: { reply: Post }) {
  const [part] = reply.parts;
  return (
    <div className="mt-1.5 mb-2.5 flex gap-2.5">
      <PersonAvatar person={reply.author} size={28} className="self-start" />
      <p className="min-w-0 pt-1 text-14 wrap-break-word">
        <PersonName person={reply.author} className="mr-1.5" />
        <bdi>{part?.text ? <RichText>{part.text}</RichText> : <PartWords part={part} />}</bdi>
      </p>
    </div>
  );
}

/** What someone wrote, as plain text. For where nothing in it can be pressed, such as a quote. */
export function PartWords({ part }: { part: Part | undefined }) {
  if (!part) return null;
  // Every second piece is a handle or a tag, in its own direction as in the whole post.
  return plainWords(withoutLink(part) || part.text, part.media)
    .split(/(\B[@#$]\w+)/)
    .map((piece, index) =>
      // oxlint-disable-next-line react/no-array-index-key -- They never change places.
      index % 2 === 0 ? piece : <bdi key={index}>{piece}</bdi>,
    );
}

export function LinkCard({ link }: { link: Card }) {
  const { url, site, title, description, image } = link;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer nofollow ugc"
      className="press mt-2.5 mb-1.5 flex overflow-hidden rounded-xl shadow-[inset_0_0_0_1px_var(--ring)] hover:bg-fill active:scale-100!"
    >
      {image && (
        <span className="photo-edge relative w-30 shrink-0 self-stretch rounded-l-xl max-tablet:w-26">
          <Picture
            src={image}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full rounded-l-xl object-cover dark:brightness-92"
          />
        </span>
      )}
      <span className="min-w-0 px-4 py-3">
        <span className="block truncate text-13 text-ink-3">{site}</span>
        <span className="mt-0.5 block truncate text-15 font-medium text-ink">{title}</span>
        {description && (
          <span className="mt-0.5 line-clamp-2 text-13 text-ink-2">{description}</span>
        )}
      </span>
    </a>
  );
}

export const GONE = {
  deleted: "This post was deleted.",
  blocked: "You can’t see this post.",
  missing: "This post doesn’t exist.",
} as const;

/** Where a post was, or where the reader may not look. */
export const GonePost = ({ gone }: Gone) => (
  <p className="mt-2.5 mb-1.5 rounded-xl px-3.5 py-3 text-14 text-ink-3 shadow-[inset_0_0_0_1px_var(--ring)]">
    {GONE[gone]}
  </p>
);

export function Quote({ quote }: { quote: PlainPost | Gone }) {
  if ("gone" in quote) return <GonePost {...quote} />;
  const { author, parts, kind, publishedAt, dueAt } = quote;
  const [part] = parts;
  const [photo] = part?.media ?? [];
  return (
    <Link
      {...postLink(quote)}
      className="press mt-2.5 mb-1.5 block rounded-xl px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--ring)] hover:bg-fill active:scale-100!"
    >
      <span className="flex items-baseline gap-x-2 text-14 max-narrow:flex-wrap">
        <Avatar person={author} size={20} className="self-center" />
        <span className="truncate font-strong">{author.name}</span>
        <Age at={publishedAt ?? dueAt} className="-ml-0.5 shrink-0 text-ink-3" />
        {kind === "post" && (
          <span className="ml-auto shrink-0 pl-2 text-13 text-ink-3">
            <Written post={quote} />
          </span>
        )}
      </span>
      <span className="mt-1.5 flex gap-3">
        <span
          dir="auto"
          className="line-clamp-5 min-w-0 grow text-14 wrap-break-word whitespace-pre-wrap text-ink [unicode-bidi:plaintext]"
        >
          <PartWords part={part} />
        </span>
        {photo && !quote.sensitive && (
          <span
            className="photo-edge relative size-18 shrink-0 rounded-lg"
            style={{ backgroundColor: photo.color ?? undefined }}
          >
            <Picture
              src={photo.poster ?? photo.small}
              alt={photo.alt}
              loading="lazy"
              className="size-full rounded-lg object-cover dark:brightness-92"
            />
          </span>
        )}
      </span>
    </Link>
  );
}

/** What is left of something that was deleted, on the day it was due. */
function DeletionLine({ row }: { row: Extract<ShownRow, { kind: "deleted" }> }) {
  const { author, dueAt } = row;
  const { person: me } = useMe();
  const { now, timeZone } = useClock();
  const text = deletionText(row, dayPhrase(new Date(dueAt), now, timeZone));
  const isMine = author.id === me?.id;
  return (
    <Row label={`${isMine ? "You" : author.name} ${text}`} className="items-center pt-3.5! pb-3.5!">
      <span className="flex w-10 shrink-0 justify-center">
        <Avatar person={author} size={24} className="opacity-70" />
      </span>
      <p className="text-14 text-pretty text-ink-3">
        {isMine ? "You" : <PersonName person={author} className="font-medium! text-ink-2!" />}{" "}
        {text}
      </p>
    </Row>
  );
}
