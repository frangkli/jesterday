import type { ComponentProps, ReactNode } from "react";

import { cn } from "#/lib/cn.ts";

/** How full a field is before it says how much room is left. */
const NEARLY_FULL = 0.8;

interface TextFieldProps extends Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "className" | "size"
> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Always shows how many letters there are, and not only near the end. */
  hasCount?: boolean;
  /** Grows with what is in it. */
  isLong?: boolean;
  /** Under it: what is wrong, or what to know. */
  problem?: ReactNode;
  note?: ReactNode;
  className?: string;
}

const box = "field w-full px-3 text-14 text-ink max-tablet:text-16";

/** A label, the field, and what there is to say about it. */
export function TextField({
  label,
  value,
  onChange,
  hasCount,
  isLong,
  problem,
  note,
  className,
  maxLength,
  ...input
}: TextFieldProps) {
  const count = maxLength && (hasCount || value.length >= maxLength * NEARLY_FULL);
  const field = {
    value,
    maxLength,
    "aria-invalid": problem ? true : undefined,
  };
  return (
    <label className={cn("block text-13 text-ink-2", className)}>
      <span className="mb-1.5 flex justify-between gap-4">
        {label}
        {count && (
          <span
            className={cn("tabular-nums", value.length >= maxLength ? "text-ink" : "text-ink-3")}
          >
            {value.length} / {maxLength}
          </span>
        )}
      </span>
      {isLong ? (
        <textarea
          {...field}
          dir="auto"
          rows={3}
          onChange={(event) => onChange(event.target.value)}
          className={cn(box, "block field-sizing-content min-h-20 resize-none py-2")}
        />
      ) : (
        <input
          {...input}
          {...field}
          dir="auto"
          onChange={(event) => onChange(event.target.value)}
          className={cn(box, "h-9 max-tablet:h-11")}
        />
      )}
      {(problem || note) && (
        <span role="status" className={cn("mt-1.5 block", problem ? "text-liked" : "text-ink-3")}>
          {problem || note}
        </span>
      )}
    </label>
  );
}
