import type { ReactNode } from "react";

import { cn } from "#/lib/cn.ts";

import { KeyDownIcon, KeyLeftIcon, KeyReturnIcon, KeyRightIcon, KeyUpIcon } from "./icons.tsx";

/** Arrows are drawn, because the ones in the font are thinner and smaller than its letters. */
const DRAWN: Record<string, { icon: ReactNode; name: string }> = {
  "↑": { icon: <KeyUpIcon />, name: "Up" },
  "↓": { icon: <KeyDownIcon />, name: "Down" },
  "←": { icon: <KeyLeftIcon />, name: "Left" },
  "→": { icon: <KeyRightIcon />, name: "Right" },
  "↵": { icon: <KeyReturnIcon />, name: "Enter" },
};

export function Kbd({ children, className }: { children: string; className?: string }) {
  const { icon, name } = DRAWN[children] ?? {};
  return (
    <kbd
      className={cn(
        "relative inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-[5px] px-1 font-sans text-11 font-medium text-ink-3 shadow-[0_0_0_1px_var(--ring)]",
        className,
      )}
    >
      {icon ?? children}
      {name && <span className="sr-only">{name}</span>}
    </kbd>
  );
}
