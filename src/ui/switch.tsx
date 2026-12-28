import { Switch as Base } from "@base-ui/react/switch";
import type { ReactNode } from "react";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** What it means to turn it on. */
  children?: ReactNode;
}

/** A line with a switch at its end. The whole line can be pressed. */
export const Switch = ({ checked, onChange, label, children }: SwitchProps) => (
  <label className="flex min-h-11 items-center gap-4 select-none">
    <span className="min-w-0 grow">
      <span className="block text-15">{label}</span>
      {children && <span className="block text-13 text-pretty text-ink-3">{children}</span>}
    </span>
    <Base.Root
      checked={checked}
      onCheckedChange={onChange}
      className="flex h-6 w-10 shrink-0 rounded-full bg-fill-strong p-0.5 shadow-[inset_0_0_0_1px_var(--field-line)] transition-colors duration-160 ease-soft data-checked:bg-solid data-checked:shadow-none"
    >
      <Base.Thumb className="size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(22_22_30/0.25)] transition-[translate,background-color] duration-200 ease-out data-checked:translate-x-4 data-checked:bg-on-solid forced-colors:bg-[CanvasText] forced-colors:data-checked:bg-[HighlightText]" />
    </Base.Root>
  </label>
);
