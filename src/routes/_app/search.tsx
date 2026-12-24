import { createFileRoute } from "@tanstack/react-router";
import * as z from "zod/mini";

import { SearchPage } from "#/features/search/search-page.tsx";
import { load, param, title } from "#/lib/load.ts";
import { searchPeopleQuery, searchPostsQuery, suggestedQuery, trendsQuery } from "#/lib/queries.ts";

const Search = z.object({
  q: param(z.string().check(z.maxLength(200))),
  tab: param(z.enum(["latest", "media", "people"])),
});

export const Route = createFileRoute("/_app/search")({
  validateSearch: Search,
  loaderDeps: ({ search: { q = "", tab } }) => ({ q: q.trim(), tab }),
  loader: async ({ context: { queryClient, me }, deps: { q, tab } }) => {
    if (!q) {
      if (me.person)
        await load(
          queryClient.ensureQueryData(suggestedQuery),
          queryClient.ensureQueryData(trendsQuery),
        );
      return;
    }
    await load(
      tab === "people"
        ? queryClient.ensureInfiniteQueryData(searchPeopleQuery(q))
        : queryClient.ensureInfiniteQueryData(searchPostsQuery(q, tab ?? "top")),
    );
  },
  head: ({ match: { search } }) => ({
    meta: [title(search.q ? `${search.q} - Search` : "Search")],
  }),
  component: Page,
});

function Page() {
  const { q = "", tab = "top" } = Route.useSearch();
  return <SearchPage q={q} tab={tab} />;
}
