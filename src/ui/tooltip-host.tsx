import { Tooltip as Base } from "@base-ui/react/tooltip";

import { cn } from "#/lib/cn.ts";

import { tooltip } from "./tooltip.tsx";

/** One tooltip for the whole page, because there is never more than one to see. */
export function TooltipHost() {
  return (
    <Base.Provider delay={550} closeDelay={0} timeout={300}>
      <Base.Root handle={tooltip}>
        {({ payload }) => (
          <Base.Portal>
            <Base.Positioner side={payload?.side ?? "bottom"} sideOffset={6} className="z-60">
              <Base.Popup
                className={cn(
                  "pop flex h-7 items-center gap-2 rounded-[7px] bg-solid px-2 text-13 font-medium text-on-solid shadow-floating",
                  payload?.className,
                )}
              >
                {payload?.label}
                {payload?.shortcut && (
                  <span className="font-normal opacity-60">{payload.shortcut}</span>
                )}
              </Base.Popup>
            </Base.Positioner>
          </Base.Portal>
        )}
      </Base.Root>
    </Base.Provider>
  );
}
