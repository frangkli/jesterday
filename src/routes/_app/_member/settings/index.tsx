import { createFileRoute } from "@tanstack/react-router";

import { Settings } from "#/features/settings/settings.tsx";
import { title } from "#/lib/load.ts";

export const Route = createFileRoute("/_app/_member/settings/")({
  head: () => ({ meta: [title("Settings")] }),
  component: Settings,
});
