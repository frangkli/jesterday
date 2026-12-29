/** Stands in for a list of people while it loads. */
export function PeopleSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading people">
      {Array.from({ length: count }, (_, index) => (
        <div
          // oxlint-disable-next-line react/no-array-index-key -- Identical placeholders.
          key={index}
          // As tall as someone with one line about them.
          className="flex h-15.5 items-center gap-3 max-tablet:px-4"
          style={{ opacity: 1 - index * 0.14 }}
        >
          <span className="skeleton size-10 rounded-full" />
          <span className="flex grow flex-col gap-2">
            <span className="skeleton h-2.5 w-34 rounded-full" />
            <span className="skeleton h-2.5 w-52 max-w-full rounded-full" />
          </span>
        </div>
      ))}
    </div>
  );
}
