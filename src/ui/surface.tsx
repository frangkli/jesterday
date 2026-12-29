import { createContext, type ReactNode, use } from "react";

import { cn } from "#/lib/cn.ts";

const InDialog = createContext(false);

/** Wraps what is in a dialog, so menus that open from it know they are one layer higher. */
export const DialogSurface = ({ children }: { children: ReactNode }) => (
  <InDialog value={true}>{children}</InDialog>
);

/** The look of everything that opens beside a button: menus, cards, the date and emoji pickers. */
export function useFloating(className?: string) {
  const inDialog = use(InDialog);
  return cn(
    "pop rounded-xl bg-floating shadow-floating outline-none",
    inDialog && "stacked",
    className,
  );
}
