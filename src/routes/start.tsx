import { createFileRoute, redirect } from "@tanstack/react-router";

import { Start } from "#/features/account/start.tsx";
import { title } from "#/lib/load.ts";

/** First-time setup, right after someone's first sign-in. */
export const Route = createFileRoute("/start")({
  beforeLoad: ({ context: { me } }) => {
    if (!me.setup) throw redirect({ to: "/" });
    return { setup: me.setup };
  },
  loader: ({ context: { setup } }) => setup,
  head: () => ({ meta: [title("Your profile")] }),
  component: Page,
});

function Page() {
  return <Start suggestion={Route.useLoaderData()} />;
}
