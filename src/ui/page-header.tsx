import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { cn } from "#/lib/cn.ts";
import { useMe } from "#/lib/me.ts";

import { IconButton } from "./button.tsx";
import { BackIcon } from "./icons.tsx";
import { Wordmark } from "./logo.tsx";

/** Stays at the top of the column. Its line is the width of the text, like every other line. */
export function PageHeader({ children, line = true }: { children: ReactNode; line?: boolean }) {
  return (
    <div className="page-header sticky top-0 z-20 -mx-3 bg-page px-3 pt-[env(safe-area-inset-top)] max-tablet:mx-0 max-tablet:px-4">
      <div className={cn("relative flex h-13 items-center", line && "hairline")}>{children}</div>
    </div>
  );
}

/** To where you came from, or home when this page was the first one you opened. */
export function useGoBack() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return () => {
    if (canGoBack) router.history.back();
    else void router.navigate({ to: "/" });
  };
}

export function BackButton({ className }: { className?: string | undefined }) {
  const goBack = useGoBack();
  return (
    <IconButton
      label="Back"
      data-back
      onClick={goBack}
      className={cn("mr-2.5 -ml-3 text-ink", className)}
    >
      <BackIcon />
    </IconButton>
  );
}

interface TitleHeaderProps {
  title: ReactNode;
  /** A page you come to from another one. The ones in the navigation have no way back. */
  back?: boolean | "phone";
  end?: ReactNode;
}

export function TitleHeader({ title, back, end }: TitleHeaderProps) {
  const { person } = useMe();
  return (
    <PageHeader>
      {back && <BackButton className={back === "phone" ? "tablet:hidden" : undefined} />}
      <h1 className="min-w-0 truncate text-15 font-strong">{title}</h1>
      {end && <div className="ml-auto">{end}</div>}
      {/* A phone has no other place for the name, and whoever followed a link here doesn't know it. */}
      {!person && (
        <Link
          to="/"
          aria-label="jesterday, home"
          className="press hit ml-auto flex h-9 shrink-0 items-center rounded-md pl-4 tablet:hidden"
        >
          <Wordmark className="mt-1 h-5.25 w-auto" />
        </Link>
      )}
    </PageHeader>
  );
}
