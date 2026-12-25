import { Popover } from "@base-ui/react/popover";

import { cn } from "#/lib/cn.ts";

/** How a photo or a clip fills its place. */
export const fillClass = "size-full rounded-[inherit] object-cover dark:brightness-92";

/** Small words that lie on a photo or a clip. */
export const badgeClass =
  "rounded-[5px] bg-black/60 px-1.5 text-11 leading-5 font-medium text-white tabular-nums select-none";

/** What is in it is shown by alt-card.tsx, which the page doesn’t wait for. */
export const altCard = Popover.createHandle<string>();

/** Opens what its author wrote for people who can't see it. */
export const AltButton = ({ children: alt }: { children: string }) =>
  alt && (
    <Popover.Trigger
      handle={altCard}
      payload={alt}
      aria-label="Alt, show the description"
      className={cn(badgeClass, "press hit hover:bg-black/75 data-popup-open:bg-black/75")}
    >
      Alt
    </Popover.Trigger>
  );
