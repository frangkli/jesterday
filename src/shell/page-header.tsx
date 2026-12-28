import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { cn } from "#/lib/cn.ts";
import { useMe } from "#/lib/me.ts";
import { IconButton } from "#/ui/button.tsx";
import { BackIcon } from "#/ui/icons.tsx";
import { Wordmark } from "#/ui/logo.tsx";

/** Stays at the top of the column. Its line is the width of the text, like every other line. */
export function PageHeader({ children, line = true }: { children: ReactNode; line?: boolean }) {
  return (
    <div className="page-header sticky top-0 z-20 -mx-3 bg-page px-3 pt-[env(safe-area-inset-top)] max-tablet:mx-0 max-tablet:px-4">
      <div
        className={cn(
          "relative flex h-13 items-center",
          line && "after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-line",
        )}
      >
        {children}
      </div>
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

export function BackButton() {
  const goBack = useGoBack();
  return (
    <IconButton label="Back" data-back onClick={goBack} className="mr-1.5 -ml-2 text-ink">
      <BackIcon />
    </IconButton>
  );
}

interface TitleHeaderProps {
  title: ReactNode;
  /** A page you come to from another one. The ones in the navigation have no way back. */
  back?: boolean;
  end?: ReactNode;
}

export function TitleHeader({ title, back, end }: TitleHeaderProps) {
  const { person } = useMe();
  return (
    <PageHeader>
      {back && <BackButton />}
      <h1 className="min-w-0 truncate text-15 font-strong">{title}</h1>
      {end && <div className="ml-auto">{end}</div>}
      {/* A phone has no other place for the name, and whoever followed a link here doesn't know it. */}
      {!person && (
        <Link
          to="/"
          aria-label="jesterday, home"
          className="press hit ml-auto flex h-9 shrink-0 items-center rounded-md pl-4 tablet:hidden"
        >
          <Wordmark className="mt-1 h-[21px] w-auto" />
        </Link>
      )}
    </PageHeader>
  );
}
