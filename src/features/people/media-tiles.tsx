import {
  type InfiniteData,
  type QueryKey,
  type UseSuspenseInfiniteQueryOptions,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useLightbox } from "#/features/feed/lightbox.tsx";
import { postLink } from "#/features/feed/row.tsx";
import { Rows } from "#/features/feed/rows.tsx";
import { cn } from "#/lib/cn.ts";
import type { FeedPage, Media, Post } from "#/shared/contract.ts";
import { PlayIcon, StackIcon } from "#/ui/icons.tsx";
import { More, Pages } from "#/ui/pages.tsx";
import { Picture } from "#/ui/picture.tsx";

const ACROSS = 3;

interface MediaTilesProps {
  name: string;
  query: UseSuspenseInfiniteQueryOptions<
    FeedPage,
    Error,
    InfiniteData<FeedPage, string | undefined>,
    QueryKey,
    string | undefined
  >;
  empty: ReactNode;
}

/** What someone has shown, without the words: one square for each post. */
export const MediaTiles = (props: MediaTilesProps) => (
  <Pages key={props.name} name={props.name} failed="The photos didn’t load" skeleton={<Skeleton />}>
    <Tiles {...props} />
  </Pages>
);

interface Shown {
  post: Post;
  media: Media[];
}
interface Tile extends Shown {
  /** The corners it has in common with the whole set, which are rounder than the others. */
  corners: string;
}

/** The posts that have something to show. */
export const shownIn = (pages: FeedPage[]): Shown[] =>
  pages.flatMap(({ rows }) =>
    rows.flatMap((row) => {
      if (row.kind !== "post") return [];
      const media = row.post.parts.flatMap((part) => part.media);
      return media.length > 0 ? [{ post: row.post, media }] : [];
    }),
  );

export function linesOf(shown: Shown[]): Tile[][] {
  const tiles = shown.map(({ post, media }, index) => ({
    post,
    media,
    corners: cornersOf(index, shown.length),
  }));
  return Array.from({ length: Math.ceil(tiles.length / ACROSS) }, (_, line) =>
    tiles.slice(line * ACROSS, (line + 1) * ACROSS),
  );
}

function Tiles({ name, query, empty }: MediaTilesProps) {
  const list = useSuspenseInfiniteQuery(query);
  const lines = linesOf(shownIn(list.data.pages));
  if (lines.length === 0) return empty;
  return (
    <div className="pt-3 max-tablet:pt-0.75">
      <Rows name={name} items={lines} keyOf={(line) => line[0]?.post.id ?? ""} row={TileLine} />
      <More query={list} skeleton={<Skeleton count={1} />} />
    </div>
  );
}

/** On a phone the squares go from edge to edge, without corners. */
function cornersOf(index: number, count: number) {
  const lastLine = Math.floor((count - 1) / ACROSS) * ACROSS;
  return cn(
    index === 0 && "tablet:rounded-tl-xl",
    index === Math.min(ACROSS, count) - 1 && "tablet:rounded-tr-xl",
    index === lastLine && "tablet:rounded-bl-xl",
    index === count - 1 && "tablet:rounded-br-xl",
  );
}

const lineClass = "grid grid-cols-3 gap-0.75 pb-0.75";

export const TileLine = ({ item: line }: { item: Tile[] }) => (
  <div className={lineClass}>
    {line.map((tile) => (
      <TileButton key={tile.post.id} {...tile} />
    ))}
  </div>
);

function TileButton({ post, media, corners }: Tile) {
  const lightbox = useLightbox();
  const [first] = media;
  if (!first) return null;
  const className = cn(
    "photo-edge relative block aspect-square w-full bg-share focus-visible:z-1 tablet:rounded-[3px]",
    corners,
  );
  const picture = first.poster ?? (first.kind === "image" ? first.small : null);
  const contents = (
    <>
      {picture && !post.sensitive && (
        <Picture
          src={picture}
          alt=""
          loading="lazy"
          draggable={false}
          className="size-full rounded-[inherit] object-cover dark:brightness-92"
        />
      )}
      <Badge first={first} count={media.length} isSensitive={post.sensitive} />
    </>
  );
  // Everything but a photo that may be seen has more to it than fits in a square.
  if (first.kind !== "image" || post.sensitive)
    return (
      <Link
        {...postLink(post)}
        aria-label={`${post.sensitive ? "Sensitive post" : first.alt || "Video"}. Open the post`}
        className={className}
        style={{ backgroundColor: first.color ?? undefined }}
      >
        {contents}
      </Link>
    );
  const label = media.length > 1 ? `Open photo 1 of ${media.length}` : "Open photo";
  return (
    <button
      type="button"
      aria-label={first.alt ? `${label}: ${first.alt}` : label}
      onPointerEnter={lightbox.prepare}
      onFocus={lightbox.prepare}
      onClick={(event) =>
        lightbox.open({
          post,
          photo: first.id,
          thumbnail: event.currentTarget,
          byKeyboard: event.detail === 0,
        })
      }
      data-photo={first.id}
      style={{
        backgroundColor: first.color ?? undefined,
        // Out of its place while it is open, see lightbox.tsx.
        opacity: lightbox.away === first.id ? 0 : undefined,
      }}
      className={cn(className, "cursor-zoom-in")}
    >
      {contents}
    </button>
  );
}

interface BadgeProps {
  first: Media;
  count: number;
  isSensitive: boolean;
}

function Badge({ first, count, isSensitive }: BadgeProps) {
  if (isSensitive)
    return (
      <span className="absolute inset-0 flex items-center justify-center rounded-[inherit] bg-track px-2 text-center text-13 text-ink-3">
        Sensitive
      </span>
    );
  if (first.kind === "gif") return <span className={badge}>GIF</span>;
  if (first.kind === "video")
    return (
      <span className={badge}>
        <PlayIcon className="size-3.5" />
        <span className="sr-only">Video</span>
      </span>
    );
  if (count < 2) return null;
  return (
    <span className={badge}>
      <StackIcon className="size-3.5" />
      {count}
    </span>
  );
}

const badge =
  "pointer-events-none absolute right-1.5 bottom-1.5 flex h-5 items-center gap-1 rounded-[5px] bg-black/60 px-1.5 text-11 font-medium text-white tabular-nums";

const Skeleton = ({ count = 3 }: { count?: number }) => (
  <div role="status" aria-label="Loading photos" className="pt-3 max-tablet:pt-0.75">
    {Array.from({ length: count }, (_, line) => (
      // oxlint-disable-next-line react/no-array-index-key -- Identical placeholders.
      <div key={line} className={lineClass}>
        {[0, 1, 2].map((tile) => (
          <span key={tile} className="skeleton aspect-square tablet:rounded-[3px]" />
        ))}
      </div>
    ))}
  </div>
);
