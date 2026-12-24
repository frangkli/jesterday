import { queryOptions } from "@tanstack/react-query";

import type { Person } from "#/shared/contract.ts";

/** Sample people and skipping time, on a developer's machine only. See src/routes/api/local.ts. */
const ADDRESS = "/api/local";

export const samplePeopleQuery = queryOptions({
  queryKey: ["local", "people"],
  queryFn: async (): Promise<Person[]> => {
    const response = await fetch(ADDRESS);
    if (!response.ok) throw new Error("No sample people");
    return response.json();
  },
  staleTime: Number.POSITIVE_INFINITY,
});

type Wish =
  | { action: "sign-in"; handle: string }
  | { action: "sign-out" }
  | { action: "skip"; days: number };

/** Everything on the page may have changed after this, so it starts over at `next`. */
export async function local(wish: Wish, next = location.href) {
  const response = await fetch(ADDRESS, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(wish),
  });
  if (!response.ok) throw new Error("That didn’t work");
  location.assign(next);
}
