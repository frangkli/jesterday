import { createFileRoute } from "@tanstack/react-router";
import * as z from "zod/mini";

import { loadArrivals } from "#/features/home/arrivals.ts";
import { Home } from "#/features/home/home.tsx";
import { Welcome } from "#/features/home/welcome.tsx";
import { load, param, title } from "#/lib/load.ts";
import { useMe } from "#/lib/me.ts";
import { feedQuery, listsQuery } from "#/lib/queries.ts";

/** `following`, or `list:` and an id. Without it, the feed for you. */
const Search = z.object({
  feed: param(z.string().check(z.regex(/^(following|list:[0-9a-z]{16})$/))),
});

export const Route = createFileRoute("/_app/")({
  validateSearch: Search,
  loaderDeps: ({ search }) => ({ feed: search.feed ?? "for-you" }),
  loader: async ({ context: { queryClient, me }, deps: { feed } }) => {
    if (!me.person) return { arrivals: await loadArrivals() };
    await load(
      queryClient.ensureInfiniteQueryData(feedQuery(feed)),
      queryClient.ensureQueryData(listsQuery),
    );
    return { arrivals: [] };
  },
  head: ({ match: { context } }) => ({ meta: context.me.person ? [title("Home")] : [] }),
  component: Page,
});

function Page() {
  const { person } = useMe();
  const { feed = "for-you" } = Route.useSearch();
  const { arrivals } = Route.useLoaderData();
  return person ? <Home feed={feed} /> : <Welcome arrivals={arrivals} />;
}
