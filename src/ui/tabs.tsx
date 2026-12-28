import { Tabs as Base } from "@base-ui/react/tabs";
import { cloneElement, type ReactElement } from "react";

import { cn } from "#/lib/cn.ts";

interface TabsProps<Value extends string> {
  value: Value;
  /** `link` is where the tab leads. Its words are the label. */
  tabs: { value: Value; label: string; link: ReactElement<Record<string, unknown>> }[];
  className?: string;
}

/** The router calls a link current when the address goes on from it, and only one tab can be. */
const EXACT = { exact: true, includeSearch: true };

/** Plain words. The short line under the chosen one slides to the next, over a hairline if there is one. */
export function Tabs<Value extends string>({ value, tabs, className }: TabsProps<Value>) {
  return (
    <Base.Root value={value} className={cn("min-w-0", className)}>
      {/* What doesn't fit is a swipe away. At both ends there is room for the ring around a tab. */}
      <Base.List className="edge-fades relative -mx-2 flex h-13 [scrollbar-width:none] gap-6 overflow-x-auto overflow-y-hidden px-2 max-narrow:gap-4">
        {tabs.map((tab) => (
          <Base.Tab
            key={tab.value}
            value={tab.value}
            nativeButton={false}
            render={cloneElement(tab.link, { activeOptions: EXACT })}
            className="hit flex h-full shrink-0 items-center text-15 font-medium text-ink-3 hover-fade outline-none select-none before:absolute before:-inset-x-1.5 before:inset-y-2.5 before:rounded-md before:outline-focus hover:text-ink focus-visible:before:outline-2 data-active:text-ink"
          >
            {tab.label}
          </Base.Tab>
        ))}
        <Base.Indicator
          renderBeforeHydration
          className="absolute bottom-0 left-0 h-[1.5px] w-(--active-tab-width) translate-x-(--active-tab-left) rounded-full bg-ink transition-[translate,width] duration-260 ease-out"
        />
      </Base.List>
    </Base.Root>
  );
}
