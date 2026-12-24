import { Link } from "@tanstack/react-router";

import { Wordmark } from "#/ui/logo.tsx";

/** What someone sees who isn't signed in: what this is, in as few words as it takes. */
export function Welcome() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-104 flex-col justify-center px-6 py-16">
      <Wordmark className="h-[34px] w-auto self-start" />
      <h1 className="mt-10 text-22 font-strong text-balance">
        Everything you post goes out later, never now.
      </h1>
      <p className="mt-2 text-16 text-pretty text-ink-2">
        A month from now, unless you choose another day. You can’t change it once it’s written, and
        people will see if you take it back.
      </p>
      <Link
        to="/sign-in"
        className="press hit mt-8 flex h-11 items-center self-start rounded-[10px] bg-solid px-5 text-15 font-medium text-on-solid shadow-solid select-none hover:bg-solid-hover"
      >
        Sign in
      </Link>
    </main>
  );
}
