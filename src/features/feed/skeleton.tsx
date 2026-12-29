/** The room a row takes, and the line that ends it: it starts and stops where the text does. */
export const rowFrame =
  "relative -mx-3 flex gap-3 px-3 pt-4 pb-2 max-tablet:mx-0 max-tablet:px-4 max-tablet:pt-3.5 after:absolute after:right-3 after:bottom-0 after:left-16 after:h-px after:bg-line max-tablet:after:right-4 max-tablet:after:left-17";

const WIDTHS = ["84%", "62%", "91%", "48%", "73%"];

/** A line of text that is still to come, in the room of a real one. */
export const TextLine = ({ width }: { width: string }) => (
  <span className="flex h-5.5 items-center">
    <span className="skeleton h-2.5 rounded-full" style={{ width }} />
  </span>
);

interface FeedSkeletonProps {
  count?: number;
  /** Not for replies, which are mostly words. */
  hasPhotos?: boolean;
}

/** Stands in for posts while they load, at the size of short ones, so nothing jumps when they come. */
export function FeedSkeleton({ count = 5, hasPhotos = true }: FeedSkeletonProps) {
  return (
    <div role="status" aria-label="Loading posts">
      {Array.from({ length: count }, (_, index) => (
        <div
          // oxlint-disable-next-line react/no-array-index-key -- Identical placeholders.
          key={index}
          className={rowFrame}
          style={{ opacity: 1 - index * 0.16 }}
        >
          <span className="skeleton size-10 rounded-full" />
          <span className="grow">
            <TextLine width="8.5rem" />
            <TextLine width={WIDTHS[index % WIDTHS.length] ?? ""} />
            {hasPhotos && index % WIDTHS.length === 1 && (
              <span className="skeleton mt-2.5 mb-1.5 block h-60 rounded-xl" />
            )}
            {/* The buttons are the same under every post, so they only need their room. */}
            <span className="mt-0.5 block h-8 max-tablet:h-9" />
          </span>
        </div>
      ))}
    </div>
  );
}
