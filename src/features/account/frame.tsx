import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Wordmark } from "#/ui/logo.tsx";

/** The narrow page for signing in and for the first steps after it. */
export const AccountFrame = ({ end, children }: { end?: ReactNode; children: ReactNode }) => (
  <main className="mx-auto min-h-dvh max-w-100 overflow-x-clip px-6 pt-[clamp(20px,12vh,136px)] pb-16 max-tablet:px-5">
    <div className="mb-10 flex items-center justify-between text-14 text-ink-3">
      <Link to="/" aria-label="jesterday, home" className="rounded-md">
        <Wordmark className="h-[23px] w-auto text-ink" />
      </Link>
      {end}
    </div>
    {children}
  </main>
);

/** What a step is about, and one or two sentences below it. */
export const StepTitle = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="mb-6">
    <h1 className="text-22 font-strong text-balance">{title}</h1>
    {children && <p className="mt-1.5 text-15 text-pretty text-ink-2">{children}</p>}
  </div>
);
