import type { ReactNode } from "react";

import { Button } from "./button.tsx";

interface EmptyProps {
  title: string;
  children: ReactNode;
  action?: { label: string; onClick: () => void };
}

/** For lists with nothing in them, and for things that didn't load. */
export function Empty({ title, children, action }: EmptyProps) {
  return (
    <div className="flex flex-col items-center px-6 py-24 text-center">
      <h2 className="text-15 font-medium">{title}</h2>
      <p className="mt-1 max-w-72 text-14 text-balance text-ink-2">{children}</p>
      {action && (
        <Button className="mt-5" onClick={() => action.onClick()}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
