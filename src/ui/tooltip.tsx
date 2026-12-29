import { Tooltip as Base } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";

interface Label {
  /** Without one there is no tooltip, but the button stays the same button. */
  label: ReactNode;
  /** The key that does the same thing. */
  shortcut?: string;
  side?: "top" | "bottom" | "right";
  className?: string;
}

/** The tooltip itself is in tooltip-host.tsx, which the page doesn't wait for. */
export const tooltip = Base.createHandle<Label>();

/** Names what you rest on. Never opens by touch. */
export function Tooltip({
  children,
  ...label
}: Label & { children: ReactElement<Record<string, unknown>> }) {
  return (
    <Base.Trigger
      handle={tooltip}
      payload={label}
      disabled={!label.label}
      delay={550}
      render={children}
    />
  );
}
