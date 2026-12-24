import { createFileRoute } from "@tanstack/react-router";

import { Account } from "#/features/settings/account.tsx";
import { title } from "#/lib/load.ts";

export const Route = createFileRoute("/_app/_member/settings/account")({
  head: () => ({ meta: [title("Account")] }),
  component: Account,
});
