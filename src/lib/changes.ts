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
 * the middle can't wipe them. Only the server's answer is written.
 */
type Send = <Variables, Answer>(
  variables: Variables,
  options: MutationOptions<Answer, Error, Variables>,
) => void;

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
      .catch(() => {});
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
