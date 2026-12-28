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

/** Plain words on a hairline. The short line under the chosen one slides to the next. */
export function Tabs<Value extends string>({ value, tabs, className }: TabsProps<Value>) {
  return (
    <Base.Root value={value} className="min-w-0">
      <Base.List className={cn("relative flex h-13 gap-6", className)}>
        {tabs.map((tab) => (
          <Base.Tab
            key={tab.value}
            value={tab.value}
            nativeButton={false}
            render={cloneElement(tab.link, { activeOptions: EXACT })}
            className="hit flex h-full shrink-0 items-center text-15 font-medium text-ink-3 hover-fade select-none hover:text-ink data-active:text-ink data-pressed:text-ink data-pressed:opacity-100"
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
