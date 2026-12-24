import { Menu as Base } from "@base-ui/react/menu";
import type { ReactElement } from "react";

import { Tooltip } from "./tooltip.tsx";

/**
 * One menu for many buttons, such as those under every post. Each button brings its `payload`. The
 * menu itself is a `SharedMenu` from menu.tsx, which the page doesn’t wait for.
 */
export const createMenu = Base.createHandle;
export type MenuHandle<Payload> = ReturnType<typeof createMenu<Payload>>;

interface MenuTriggerProps<Payload> {
  handle: MenuHandle<Payload>;
  payload: Payload;
  trigger: ReactElement<Record<string, unknown>>;
  tooltip?: string;
}

export const MenuTrigger = <Payload,>({ trigger, tooltip, ...menu }: MenuTriggerProps<Payload>) => (
  <Tooltip label={tooltip}>
    <Base.Trigger render={trigger} {...menu} />
  </Tooltip>
);
