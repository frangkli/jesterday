import { createFileRoute } from "@tanstack/react-router";

import { MutedWords } from "#/features/settings/muted-words.tsx";
import { load, title } from "#/lib/load.ts";
import { mutedWordsQuery } from "#/lib/queries.ts";

export const Route = createFileRoute("/_app/_member/settings/words")({
  loader: ({ context: { queryClient } }) => load(queryClient.ensureQueryData(mutedWordsQuery)),
  head: () => ({ meta: [title("Muted words")] }),
  component: MutedWords,
});
