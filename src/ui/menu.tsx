import { Menu as Base } from "@base-ui/react/menu";
import { type ComponentProps, type ReactElement, type ReactNode, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { useIsPhone } from "#/lib/use-media.ts";
import { useLayer } from "#/state/layers.ts";

import { CheckIcon } from "./icons.tsx";
import { createMenu, type MenuHandle, MenuTrigger } from "./menu-trigger.tsx";
import { useFloating } from "./surface.tsx";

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
  useLayer(isOpen && isPhone, () => handle.close());
  const popup = useFloating(cn("min-w-52 p-1", className));
  return (
    <Base.Root handle={handle} modal={isPhone} onOpenChange={setOpen}>
      {({ payload }) => (
        <Base.Portal>
          <Base.Positioner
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
  "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-14 text-ink select-none max-tablet:h-11 max-tablet:text-15 [&_svg]:shrink-0 [&_svg]:text-ink-2";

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

export const MenuSeparator = () => <Base.Separator className="-mx-1 my-1 h-px bg-line" />;

interface MenuChoiceProps<Value extends string> {
  /** Goes away once one is chosen. Leave out to stay and see what each of them does. */
  closes?: boolean;
  value: Value;
  onChange: (value: Value) => void;
  options: readonly { value: Value; label: string; icon?: ReactNode }[];
}

/** One of a few, with a check at the one that holds. */
export function MenuChoice<Value extends string>({
  closes = false,
  value,
  onChange,
  options,
}: MenuChoiceProps<Value>) {
  return (
    <Base.RadioGroup value={value} onValueChange={(next: Value) => onChange(next)}>
      {options.map((option) => (
        <Base.RadioItem
          key={option.value}
          value={option.value}
          closeOnClick={closes}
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
