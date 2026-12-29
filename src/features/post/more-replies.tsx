import { useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, Suspense, useLayoutEffect, useRef, useState } from "react";

import { postLink } from "#/features/feed/row.tsx";
import { isGone } from "#/lib/cache.ts";
import { plural } from "#/lib/plural.ts";
import { repliesQuery } from "#/lib/queries.ts";
import { explain } from "#/lib/query-client.ts";
import { toast } from "#/lib/toast.ts";
import { Button } from "#/ui/button.tsx";
import { glide } from "#/ui/glide.tsx";

import { type Chain, type ChainLink, type ReplyItem, useChain } from "./chain.ts";
import { MakesRoom, ReplyPlace } from "./reply-place.tsx";

/** What someone asked for. It is still there when they come back to the page. */
const opened = new Set<string>();
export const wasOpened = (name: string) => opened.has(name);

interface OpensInPlaceProps {
  name: string;
  /** Says what there is. */
  words: string;
  load: () => Promise<unknown>;
  children: ReactNode;
}

/** A row that fetches something when it is pressed, and then opens into it. */
export function OpensInPlace({ name, words, load, children }: OpensInPlaceProps) {
  const [isOpen, setOpen] = useState(opened.has(name));
  const [isLoading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<number>(null);

  useLayoutEffect(() => {
    if (!isOpen || !box.current || from.current === null) return;
    void glide(box.current, from.current);
    from.current = null;
  }, [isOpen]);

  const open = async () => {
    setLoading(true);
    try {
      await load();
      opened.add(name);
      from.current = box.current?.offsetHeight ?? 0;
      setOpen(true);
    } catch (error) {
      toast(explain(error, "The replies didn’t load."), undefined, "note");
    }
    setLoading(false);
  };

  return (
    <div ref={box}>
      {isOpen ? (
        children
      ) : (
        <MoreRow>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void open()}
            className={moreClass}
          >
            {isLoading ? "Loading…" : words}
          </button>
        </MoreRow>
      )}
    </div>
  );
}

const moreClass =
  "hover-fade flex h-10 w-full items-center rounded-xl pl-16 text-14 text-ink-2 select-none hover:bg-fill hover:text-ink touch:h-11 max-tablet:rounded-none max-tablet:pl-17";

/** Where the line ends, with a way to go on. */
const MoreRow = ({ children }: { children: ReactNode }) => (
  <div className="relative -mx-3 after:absolute after:right-3 after:bottom-0 after:left-16 after:h-px after:bg-line max-tablet:mx-0 max-tablet:after:right-4 max-tablet:after:left-17">
    {children}
  </div>
);

/** The answers that aren't shown yet, which open in place. */
export function MoreAnswers({ chain, more }: Chain) {
  const client = useQueryClient();
  const queryOf = (id: string) => repliesQuery(id, "relevant");
  // What was asked for stays, also when the only answer that counts is deleted: there can be some
  // under it. The last one comes first, because its answers go on where the line ends.
  const askable = chain
    .filter(
      ({ post, unseen }) =>
        isGone(post) || unseen > 0 || client.getQueryData(queryOf(post.id).queryKey),
    )
    .map(({ post }) => post.id)
    .toReversed();

  return (
    <OpensInPlace
      name={chain[0]?.post.id ?? ""}
      words={plural(more, "more reply", "more replies")}
      load={() => Promise.all(askable.map((id) => client.fetchInfiniteQuery(queryOf(id))))}
    >
      {askable.map((id, index) => (
        // One of them can get its first answer later, and is fetched then.
        <Suspense key={id}>
          <AnswersTo
            id={id}
            shown={chain}
            follows={id === chain.at(-1)?.post.id}
            isLast={index === askable.length - 1}
          />
        </Suspense>
      ))}
    </OpensInPlace>
  );
}

interface AnswersToProps {
  id: string;
  /** What is on the page already. */
  shown: ChainLink[];
  /** Whether it is right above, so the first answer goes on from it. */
  follows: boolean;
  /** Whether the line ends with these. */
  isLast: boolean;
}

function AnswersTo({ id, shown, follows, isLast }: AnswersToProps) {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage } = useSuspenseInfiniteQuery(
    repliesQuery(id, "relevant"),
  );
  const known = new Set(shown.map(({ post }) => post.id));
  const items = data.pages.flatMap((page) => page.items).filter(({ post }) => !known.has(post.id));
  return (
    <>
      {items.map((item, index) => (
        <AnswerTo
          key={item.post.id}
          item={item}
          goesOn={!isLast || hasNextPage || index < items.length - 1}
          isApart={index > 0 || !follows}
        />
      ))}
      {hasNextPage && (
        <MoreRow>
          <Button
            variant="quiet"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
            className={moreClass}
          >
            {isFetchingNextPage ? "Loading…" : "Show more"}
          </Button>
        </MoreRow>
      )}
    </>
  );
}

interface AnswerToProps {
  item: ReplyItem;
  goesOn: boolean;
  isApart: boolean;
}

function AnswerTo({ item, goesOn, isApart }: AnswerToProps) {
  const { chain, more } = useChain(item);
  return (
    <div>
      {chain.map((shown, index) => (
        <MakesRoom key={shown.post.id} post={shown.post}>
          <ReplyPlace
            {...shown}
            goesOn={goesOn || shown.goesOn}
            isApart={index === 0 ? isApart : shown.isApart}
          />
        </MakesRoom>
      ))}
      {more > 0 && !isGone(item.post) && (
        <MoreRow>
          <Link {...postLink(item.post)} className={moreClass}>
            {plural(more, "more reply", "more replies")}
          </Link>
        </MoreRow>
      )}
    </div>
  );
}
