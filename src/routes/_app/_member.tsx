import { createFileRoute, redirect } from "@tanstack/react-router";

/** Pages that are only about you. Signing in leads back to them. */
export const Route = createFileRoute("/_app/_member")({
  beforeLoad: ({ context: { me }, location }) => {
    if (!me.person) throw redirect({ to: "/sign-in", search: { next: location.href } });
  },
});
