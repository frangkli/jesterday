import { createFileRoute, redirect } from "@tanstack/react-router";
import * as z from "zod/mini";

import { SignIn } from "#/features/account/sign-in.tsx";
import { OwnAddress, param, title } from "#/lib/load.ts";

const Search = z.object({
  /** Where to go afterwards. */
  next: param(OwnAddress),
  /** Set on the way back from X. */
  from: param(z.literal("x")),
});

export const Route = createFileRoute("/sign-in")({
  validateSearch: Search,
  beforeLoad: ({ context: { me }, search: { next } }) => {
    if (me.person) throw redirect({ href: next ?? "/" });
  },
  head: () => ({ meta: [title("Sign in")] }),
  component: Page,
});

function Page() {
  const { next, from } = Route.useSearch();
  return <SignIn next={next ?? "/"} isBackFromX={from === "x"} />;
}
