import { queryOptions } from "@tanstack/react-query";

import type { Gone, Person, Post } from "#/shared/contract.ts";

import { startOver } from "./session.ts";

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
  | { action: "newcomer" }
  | { action: "sign-out" }
  | { action: "skip"; days: number };

async function ask(wish: Wish) {
  const response = await fetch(ADDRESS, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(wish),
  });
  if (!response.ok) throw new Error("The server said no");
  return response;
}

export const signInAs = (who: { handle: string } | "newcomer", next = location.href) =>
  startOver(next, () =>
    ask(who === "newcomer" ? { action: who } : { action: "sign-in", handle: who.handle }),
  );

export const signOutLocally = () => ask({ action: "sign-out" });

/** What went out in the time that was skipped. */
export interface Skipped {
  mine: { what: "post" | "repost"; post: Post | Gone; at: string }[];
  others: number;
}

/** Names the skipping, so that others can tell when it is going on. */
export const SKIPPING = ["local", "skip"];

export async function skip(days: number): Promise<Skipped> {
  return (await ask({ action: "skip", days })).json();
}
