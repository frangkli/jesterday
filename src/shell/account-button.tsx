import type { ReactElement } from "react";

import { createMenu, MenuTrigger } from "#/ui/menu-trigger.tsx";

/** What is in it is in account-menu.tsx. */
export const accountMenu = createMenu<undefined>();

/** Makes a button open the menu of your account. */
export const AccountButton = ({
  children,
}: {
  children: ReactElement<Record<string, unknown>>;
}) => <MenuTrigger handle={accountMenu} payload={undefined} trigger={children} />;
