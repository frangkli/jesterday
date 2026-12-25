import { createFileRoute } from "@tanstack/react-router";
import * as z from "zod/mini";

import { SearchPage } from "#/features/search/search-page.tsx";
import { nameIn } from "#/features/search/words.ts";
import { load, param, title } from "#/lib/load.ts";
import {
  calledQuery,
  searchPeopleQuery,
  searchPostsQuery,
  suggestedQuery,
  trendsQuery,
} from "#/lib/queries.ts";

const Search = z.object({
  q: param(z.string().check(z.maxLength(200))),
  tab: param(z.enum(["latest", "media", "people"])),
});

export const Route = createFileRoute("/_app/search")({
  validateSearch: Search,
  loaderDeps: ({ search: { q = "", tab } }) => ({ q: q.trim(), tab }),
  loader: async ({ context: { queryClient }, deps: { q, tab } }) => {
    if (!q) {
      await load(
        queryClient.ensureQueryData(suggestedQuery),
        queryClient.ensureQueryData(trendsQuery),
      );
      return;
    }
    if (tab === "people") await load(queryClient.ensureInfiniteQueryData(searchPeopleQuery(q)));
    else if (tab) await load(queryClient.ensureInfiniteQueryData(searchPostsQuery(q, tab)));
    else
      await load(
        queryClient.ensureInfiniteQueryData(calledQuery(nameIn(q))),
        queryClient.ensureInfiniteQueryData(searchPostsQuery(q, "top")),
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
