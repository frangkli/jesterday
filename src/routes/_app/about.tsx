import { createFileRoute } from "@tanstack/react-router";

import { About } from "#/features/settings/about.tsx";
import { title } from "#/lib/load.ts";

export const Route = createFileRoute("/_app/about")({
  head: () => ({ meta: [title("How it works")] }),
  component: About,
});
