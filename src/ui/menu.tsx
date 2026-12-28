import { Menu as Base } from "@base-ui/react/menu";
import { type ComponentProps, type ReactElement, type ReactNode, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { useLayer } from "#/lib/layers.ts";
import { useIsPhone } from "#/lib/use-media.ts";

import { CheckIcon, ChevronRightIcon } from "./icons.tsx";
import { createMenu, type MenuHandle, MenuTrigger } from "./menu-trigger.tsx";
import { useFloating } from "./surface.tsx";

const popupClass =
  "max-h-(--available-height) max-w-(--available-width) min-w-52 overflow-y-auto overscroll-contain p-1";

interface PopupProps {
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
  sideOffset?: number;
  alignOffset?: number;
  className?: string;
}

interface MenuProps extends PopupProps {
  trigger: ReactElement<Record<string, unknown>>;
  children: ReactNode;
  /** Shown when resting on the button. */
  tooltip?: string;
}

export function Menu({ trigger, children, tooltip, ...popup }: MenuProps) {
  const [handle] = useState(() => createMenu<undefined>());
  return (
    <>
      <MenuTrigger handle={handle} payload={undefined} trigger={trigger} tooltip={tooltip} />
      <SharedMenu handle={handle} {...popup}>
        {() => children}
      </SharedMenu>
    </>
  );
}

/** Where a button is, and where it was once it is gone: what a menu does can take its button away. */
function placeOf(button: Element) {
  let last = button.getBoundingClientRect();
  return {
    contextElement: button,
    getBoundingClientRect: () => {
      if (button.isConnected) last = button.getBoundingClientRect();
      return last;
    },
  };
}

interface SharedMenuProps<Payload> extends PopupProps {
  handle: MenuHandle<Payload>;
  children: (payload: Payload | undefined) => ReactNode;
}

export function SharedMenu<Payload>({
  handle,
  children,
  align = "start",
  side = "bottom",
  sideOffset = 6,
  alignOffset = 0,
  className,
}: SharedMenuProps<Payload>) {
  const isPhone = useIsPhone();
  const [isOpen, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<ReturnType<typeof placeOf>>();
  useLayer(isOpen, () => handle.close());
  const popup = useFloating(cn(popupClass, className));
  return (
    <Base.Root
      handle={handle}
      modal={isPhone}
      onOpenChange={(next, { trigger }) => {
        setOpen(next);
        if (next && trigger) setAnchor(placeOf(trigger));
      }}
    >
      {({ payload }) => (
        <Base.Portal>
          <Base.Positioner
            anchor={anchor}
            side={side}
            align={align}
            sideOffset={sideOffset}
            alignOffset={alignOffset}
            collisionPadding={12}
            className="z-40"
          >
            <Base.Popup className={popup}>{children(payload)}</Base.Popup>
          </Base.Positioner>
        </Base.Portal>
      )}
    </Base.Root>
  );
}

/** The look of one row, shared by every menu in the product. */
export const menuRow =
  "hover-fade flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-14 text-ink select-none touch:min-h-11 touch:text-15 [&_svg]:shrink-0 [&_svg]:text-ink-2";

interface MenuItemProps extends Omit<ComponentProps<typeof Base.Item>, "className"> {
  icon?: ReactNode;
  /** Shown on the right, where dates live. */
  detail?: ReactNode;
  danger?: boolean;
  className?: string;
}

export function MenuItem({ icon, detail, danger, className, children, ...props }: MenuItemProps) {
  return (
    <Base.Item
      className={cn(
        menuRow,
        "outline-none data-disabled:text-faint data-highlighted:bg-fill",
        danger && "text-liked data-highlighted:bg-liked-fill [&_svg]:text-liked",
        className,
      )}
      {...props}
    >
      {icon}
      <span className="min-w-0 grow truncate">{children}</span>
      {detail && <span className="text-ink-3">{detail}</span>}
    </Base.Item>
  );
}

interface SubMenuProps {
  icon: ReactNode;
  label: string;
  /** What holds now, on the right. */
  detail: string;
  children: ReactNode;
}

/** A row that opens a menu of its own: beside this one, or on a phone over it. */
export function SubMenu({ icon, label, detail, children }: SubMenuProps) {
  const isPhone = useIsPhone();
  // Over the other menu it is one layer higher.
  const popup = useFloating(cn(popupClass, isPhone && "stacked"));
  return (
    <Base.SubmenuRoot>
      <Base.SubmenuTrigger
        className={cn(menuRow, "outline-none data-highlighted:bg-fill data-popup-open:bg-fill")}
      >
        {icon}
        <span className="grow">{label}</span>
        <span className="pl-3 text-ink-3">{detail}</span>
        <ChevronRightIcon className="-mr-1 -ml-1.5 text-ink-3!" />
      </Base.SubmenuTrigger>
      <Base.Portal>
        <Base.Positioner
          side={isPhone ? "bottom" : "inline-end"}
          align={isPhone ? "end" : "start"}
          sideOffset={isPhone ? -44 : 2}
          alignOffset={isPhone ? 0 : -4}
          collisionPadding={12}
          className="z-40"
        >
          <Base.Popup className={popup}>{children}</Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.SubmenuRoot>
  );
}

export const MenuSeparator = () => <Base.Separator className="-mx-1 my-1 h-px bg-line" />;

interface MenuChoiceProps<Value extends string> {
  value: Value;
  onChange: (value: Value) => void;
  options: readonly { value: Value; label: string; icon?: ReactNode }[];
  /** For a menu that is only about this. Otherwise it stays open, to see what the choice does. */
  closeOnClick?: boolean;
}

/** One of a few, with a check at the one that holds. */
export function MenuChoice<Value extends string>({
  value,
  onChange,
  options,
  closeOnClick = false,
}: MenuChoiceProps<Value>) {
  return (
    <Base.RadioGroup value={value} onValueChange={(next: Value) => onChange(next)}>
      {options.map((option) => (
        <Base.RadioItem
          key={option.value}
          value={option.value}
          closeOnClick={closeOnClick}
          className={cn(menuRow, "outline-none data-highlighted:bg-fill")}
        >
          {option.icon}
          <span className="grow">{option.label}</span>
          <Base.RadioItemIndicator>
            <CheckIcon className="text-ink!" />
          </Base.RadioItemIndicator>
        </Base.RadioItem>
      ))}
    </Base.RadioGroup>
  );
}
