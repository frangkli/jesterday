import { createFileRoute, redirect } from "@tanstack/react-router";
import * as z from "zod/mini";

import { Start } from "#/features/account/start.tsx";
import { OwnAddress, param, title } from "#/lib/load.ts";
import { suggestedQuery } from "#/lib/queries.ts";

const Search = z.object({
  step: param(z.enum(["profile", "people"])),
  /** Where they were going before they had a profile. */
  next: param(OwnAddress),
});

/** First-time setup, right after someone's first sign-in. */
export const Route = createFileRoute("/start")({
  validateSearch: Search,
  beforeLoad: ({ context: { me }, search: { step, next } }) => {
    if (me.setup) return { step: "handle" as const };
    // Without a step they came by an old link, and are long done.
    if (!me.person || !step) throw redirect({ href: next ?? "/" });
    return { step };
  },
  // Each step runs the loader, so the last one finds its people waiting.
  loaderDeps: ({ search: { step } }) => ({ step }),
  loader: ({ context: { queryClient, me } }) => {
    if (me.person) void queryClient.prefetchQuery(suggestedQuery);
  },
  head: () => ({ meta: [title("Your profile")] }),
  component: Page,
});

function Page() {
  const { step } = Route.useRouteContext();
  const { next } = Route.useSearch();
  return <Start step={step} next={next} />;
}
