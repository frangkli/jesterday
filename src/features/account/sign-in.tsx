import { Link } from "@tanstack/react-router";

import { useMe } from "#/lib/me.ts";
import { Wordmark } from "#/ui/logo.tsx";

import { SamplePeople } from "./sample-people.tsx";

export function SignIn({ next }: { next: string }) {
  const { features } = useMe();
  return (
    <main className="mx-auto flex min-h-dvh max-w-88 flex-col px-6 py-16">
      <Link to="/" aria-label="jesterday, home" className="self-start rounded-md">
        <Wordmark className="h-[23px] w-auto" />
      </Link>
      <h1 className="mt-10 mb-6 text-22 font-strong">Sign in</h1>
      {features.local && <SamplePeople next={next} />}
    </main>
  );
}
