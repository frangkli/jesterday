import { useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";

import { Rows } from "#/features/feed/rows.tsx";
import { FeedSkeleton } from "#/features/feed/skeleton.tsx";
import { plural } from "#/lib/plural.ts";
import { hiddenRepliesQuery } from "#/lib/queries.ts";
import { Glide } from "#/ui/glide.tsx";
import { More } from "#/ui/pages.tsx";

import { type Chain, type ReplyItem, useChain } from "./chain.ts";
import { MoreAnswers, OpensInPlace, wasOpened } from "./more-replies.tsx";
import { AreHidden, MakesRoom, ReplyPlace, useHasLeft } from "./reply-place.tsx";

/** A reply and what follows it, held together by a line between their photos. */
export function Reply({ item }: { item: ReplyItem }) {
  const { chain, more } = useChain(item);
  const [first] = chain;
  // What answers a hidden reply goes along with it.
  const kind = useHasLeft(item.post) ? "nothing" : "answers";
  return (
    <>
      {first && <ReplyPlace {...first} />}
      <Glide value={{ kind, chain, more }}>
        {(shown) => shown.kind === "answers" && <Below {...shown} />}
      </Glide>
    </>
  );
}

function Below({ chain, more }: Chain) {
  const isOpen = wasOpened(chain[0]?.post.id ?? "");
  return (
    <>
      {chain.slice(1).map((shown) => (
        <MakesRoom key={shown.post.id} post={shown.post}>
          <ReplyPlace {...shown} />
        </MakesRoom>
      ))}
      <Glide value={{ kind: more > 0 || isOpen ? "more" : "nothing", chain, more }}>
        {(shown) => shown.kind === "more" && <MoreAnswers {...shown} />}
      </Glide>
    </>
  );
}

/** At the end of the replies: the ones that whoever started the conversation hid, for who asks. */
export function HiddenReplies({ id, count }: { id: string; count: number }) {
  const client = useQueryClient();
  if (count === 0) return null;
  return (
    <OpensInPlace
      name={`hidden ${id}`}
      words={plural(count, "hidden reply", "hidden replies")}
      load={() => client.fetchInfiniteQuery(hiddenRepliesQuery(id))}
    >
      <h2 className="pt-5 pb-1 text-13 text-ink-3 max-tablet:px-4">Hidden replies</h2>
      <AreHidden value={true}>
        <HiddenList id={id} />
      </AreHidden>
    </OpensInPlace>
  );
}

function HiddenList({ id }: { id: string }) {
  const list = useSuspenseInfiniteQuery(hiddenRepliesQuery(id));
  return (
    <>
      <Rows
        name={`hidden ${id}`}
        items={list.data.pages.flatMap(({ items }) => items)}
        keyOf={({ post }) => post.id}
        row={Reply}
      />
      <More query={list} skeleton={<FeedSkeleton count={2} hasPhotos={false} />} />
    </>
  );
}
