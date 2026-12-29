import { createFileRoute, ScriptOnce, useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import * as z from "zod/mini";

import { Home } from "#/features/home/home.tsx";
import { load, param, title } from "#/lib/load.ts";
import { feedQuery, listsQuery } from "#/lib/queries.ts";
import { KEEP_TYPED } from "#/lib/typed-early.ts";
import { useCompose } from "#/state/compose.tsx";

/** What other apps and sites send here. Anything that is not text is left out. */
const Search = z.object({
  title: param(z.coerce.string()),
  text: param(z.coerce.string()),
  url: param(z.coerce.string()),
});

/** Home, with something already written in the composer. For "Share" on a phone, and for links. */
export const Route = createFileRoute("/_app/_member/compose")({
  validateSearch: Search,
  loader: ({ context: { queryClient } }) =>
    load(
      queryClient.ensureInfiniteQueryData(feedQuery("for-you")),
      queryClient.ensureQueryData(listsQuery),
    ),
  head: () => ({ meta: [title("New post")] }),
  component: Compose,
});

function Compose() {
  const { title: heading, text, url } = Route.useSearch();
  const navigate = useNavigate();
  const compose = useCompose();
  const begin = useEffectEvent(async () => {
    // Its own address would write it again after a reload.
    await navigate({ to: "/", replace: true });
    // Many apps put the address in the text as well.
    const words = text ?? heading ?? "";
    compose.open({ text: [words, url && !words.includes(url) && url].filter(Boolean).join("\n") });
  });
  useEffect(() => void begin(), []);
  return (
    <>
      <ScriptOnce>{KEEP_TYPED}</ScriptOnce>
      <Home feed="for-you" />
    </>
  );
}
