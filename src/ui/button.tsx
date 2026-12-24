import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentProps } from "react";

import { cn } from "#/lib/cn.ts";

const variants = {
  solid:
    "bg-solid text-on-solid shadow-solid hover:bg-solid-hover data-disabled:bg-fill data-disabled:text-faint data-disabled:shadow-none",
  outline:
    "bg-raised text-ink shadow-control hover:bg-[color-mix(in_srgb,var(--raised),var(--ink)_4%)] data-disabled:text-faint",
  soft: "bg-fill text-ink-2 hover:bg-fill-strong hover:text-ink data-disabled:text-faint",
  quiet: "text-ink-2 hover:bg-fill hover:text-ink data-disabled:text-faint",
  danger:
    "bg-danger text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_1px_2px_rgb(22_22_30/0.16)] hover:bg-danger-hover",
} as const;

const sizes = {
  32: "h-8 rounded-lg px-3 text-14",
  36: "h-9 rounded-lg px-3.5 text-14",
  44: "h-11 rounded-[10px] px-4 text-15",
} as const;

interface ButtonProps extends Omit<ComponentProps<typeof BaseButton>, "className"> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  className?: string;
}

export function Button({ variant = "outline", size = 36, className, ...props }: ButtonProps) {
  return (
    <BaseButton
      className={cn(
        "press hit inline-flex shrink-0 items-center justify-center gap-2 font-medium whitespace-nowrap select-none",
        sizes[size],
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

interface IconButtonProps extends Omit<ComponentProps<typeof BaseButton>, "className"> {
  label: string;
  className?: string;
}

/** A square button for a lone icon. The hover shape is centred on the icon. */
export function IconButton({ label, className, ...props }: IconButtonProps) {
  return (
    <BaseButton
      aria-label={label}
      className={cn(
        "press hit inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-fill hover:text-ink data-disabled:text-faint data-popup-open:bg-fill data-popup-open:text-ink",
        className,
      )}
      {...props}
    />
  );
}

/** A few words that do something, in a line of text or below a form. */
export const TextButton = (props: Omit<ComponentProps<"button">, "type" | "className">) => (
  <button
    {...props}
    type="button"
    className="hit rounded-[3px] font-medium text-ink-2 transition-colors duration-140 hover:text-ink"
  />
);
