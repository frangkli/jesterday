import type { ReactNode } from "react";

import { cn } from "#/lib/cn.ts";

import { KeyDownIcon, KeyLeftIcon, KeyReturnIcon, KeyRightIcon, KeyUpIcon } from "./icons.tsx";

/** Arrows are drawn, because the ones in the font are thinner and smaller than its letters. */
const DRAWN: Record<string, ReactNode> = {
  "↑": <KeyUpIcon />,
  "↓": <KeyDownIcon />,
  "←": <KeyLeftIcon />,
  "→": <KeyRightIcon />,
  "↵": <KeyReturnIcon />,
};

export function Kbd({ children, className }: { children: string; className?: string }) {
  return (
    <kbd
      aria-label={children}
      className={cn(
        "inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-[5px] px-1 font-sans text-11 font-medium text-ink-3 shadow-[0_0_0_1px_var(--ring)]",
        className,
      )}
    >
      {DRAWN[children] ?? children}
    </kbd>
  );
}
