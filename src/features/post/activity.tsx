import { type QueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, notFound, useLocation, useParams } from "@tanstack/react-router";

import { PeopleList } from "#/features/people/people-list.tsx";
import { isGone } from "#/lib/cache.ts";
import { load } from "#/lib/load.ts";
import { useMe } from "#/lib/me.ts";
import { postPeopleQuery, postQuery } from "#/lib/queries.ts";
import type { Me } from "#/shared/contract.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";
import { Tabs } from "#/ui/tabs.tsx";

const TABS = [
  { value: "quotes", label: "Quotes", to: "/$handle/post/$postId/quotes" },
  { value: "reposts", label: "Reposts", to: "/$handle/post/$postId/reposts" },
  { value: "likes", label: "Likes", to: "/$handle/post/$postId/likes" },
] as const;

export function ActivityHeader({ id }: { id: string }) {
  const { data } = useSuspenseQuery(postQuery(id));
  const { handle } = useParams({ from: "/_app/$handle/post/$postId" });
  const { person: me } = useMe();
  const { pathname } = useLocation();
  const current = TABS.find(({ value }) => pathname.endsWith(`/${value}`)) ?? TABS[0];
  const isMine = !isGone(data.post) && data.post.author.id === me?.id;
  return (
    <>
      <TitleHeader title="Quotes and reposts" back />
      <div className="max-tablet:px-4">
        <Tabs
          value={current.value}
          tabs={TABS.filter(({ value }) => value !== "likes" || isMine).map(
            ({ value, label, to }) => ({
              value,
              label,
              link: <Link to={to} params={{ handle, postId: id }} replace />,
            }),
          )}
          className="border-b border-line"
        />
      </div>
    </>
  );
}

const EMPTY = {
  reposts: ["No reposts yet", "When someone reposts this, they show up here."],
  likes: ["No likes yet", "Only you can see who liked your posts."],
} as const;

interface LoaderArgs {
  context: { queryClient: QueryClient; me: Me };
  params: { handle: string; postId: string };
}

/** Who reposted or liked a post. */
export const postPeople = (what: "reposts" | "likes") => ({
  loader: async ({ context: { queryClient, me }, params: { handle, postId } }: LoaderArgs) => {
    if (what === "likes" && me.person?.handle !== handle) throw notFound();
    await load(queryClient.ensureInfiniteQueryData(postPeopleQuery(postId, what)));
  },
  component: function PostPeople() {
    const { postId } = useParams({ from: "/_app/$handle/post/$postId" });
    const [title, words] = EMPTY[what];
    return (
      <PeopleList
        name={`${what} ${postId}`}
        query={postPeopleQuery(postId, what)}
        empty={<Empty title={title}>{words}</Empty>}
      />
    );
  },
});
