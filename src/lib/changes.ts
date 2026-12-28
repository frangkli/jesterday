import {
  type MutationOptions,
  type QueryClient,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { readMe } from "./me.ts";

/**
 * Changes on their way to the server are not written to the cache. They are laid over what is
 * cached, by `usePending` in posts.ts and people.ts. So a failure needs no undo, and a refetch in
 * the middle can't wipe them. Only the server's answer is written, and then `askAgain` sees to it
 * that no older one follows.
 */
type Send = <Variables, Answer>(
  variables: Variables,
  options: MutationOptions<Answer, Error, Variables>,
) => void;

/**
 * What was asked for before a change went through doesn't know of it, and would undo it on arrival.
 * So everything that is being fetched right now is asked for again.
 */
export function askAgain(client: QueryClient) {
  for (const { queryKey, state } of client.getQueryCache().findAll({ fetchStatus: "fetching" })) {
    // The next page of a list leaves the ones before it as they are, see `pages` in queries.ts.
    if (state.fetchMeta?.fetchMore) continue;
    const again = () => client.refetchQueries({ queryKey, exact: true });
    // While a page waits for its first answer, that one is let through.
    void (state.data === undefined ? again().then(again) : again());
  }
}

/**
 * Leads someone who is signed out to the sign-in page, and from there back here or to `next`. False
 * when they are signed in.
 */
export function useSignInFirst() {
  const client = useQueryClient();
  const router = useRouter();
  return (next?: string) => {
    if (readMe(client)?.person) return false;
    void router.navigate({
      to: "/sign-in",
      search: { next: next ?? router.latestLocation.href },
    });
    return true;
  };
}

/** For words that say what became of a change. What it does on the page shows before that. */
export interface Outcome {
  /** The server has it. Until then nothing says that it is done, because it may still fail. */
  onDone: () => void;
  onError: (error: Error) => void;
}

/** Sends a change, or leads to the sign-in page. Give changes to one thing the same `scope`. */
export function useSend(): (change: (send: Send, client: QueryClient) => void) => void {
  const client = useQueryClient();
  const signInFirst = useSignInFirst();
  const send: Send = (variables, options) => {
    // Failures are reported in one place, in query-client.ts.
    client
      .getMutationCache()
      .build(client, options)
      .execute(variables)
      .then(
        () => askAgain(client),
        () => {},
      );
  };
  return (change) => {
    if (!signInFirst()) change(send, client);
  };
}

/** The changes to one thing that the server hasn't answered yet, oldest first. */
export const usePendingChanges = <Change>(mutationKey: readonly string[]) =>
  useMutationState({
    filters: { mutationKey, status: "pending" },
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The key picks our own type.
    select: (mutation) => mutation.state.variables as Change,
  });
