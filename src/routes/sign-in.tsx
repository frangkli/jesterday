import { createFileRoute, redirect } from "@tanstack/react-router";
import * as z from "zod/mini";

import { SignIn } from "#/features/account/sign-in.tsx";
import { param, title } from "#/lib/load.ts";

const Search = z.object({
  /** Where to go afterwards. Only addresses of our own. */
  next: param(z.string().check(z.regex(/^\/(?![/\\])/))),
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
  const { next } = Route.useSearch();
  return <SignIn next={next ?? "/"} />;
}
