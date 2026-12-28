import { useNavigate } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useMe } from "#/lib/me.ts";
import { toast } from "#/lib/toast.ts";
import { useIsPhone } from "#/lib/use-media.ts";
import { useCompose } from "#/state/compose.tsx";
import { signOut } from "#/state/sign-out.ts";
import { setTheme, type Theme, useTheme } from "#/state/theme.ts";
import { accountMenu } from "#/ui/account-button.tsx";
import {
  DisplayIcon,
  KeyboardIcon,
  ListsIcon,
  LogOutIcon,
  MoonIcon,
  SettingsIcon,
  SmallPersonIcon,
  SmallSaveIcon,
  SunIcon,
} from "#/ui/icons.tsx";
import { Kbd } from "#/ui/kbd.tsx";
import { MenuChoice, MenuItem, MenuSeparator, SharedMenu } from "#/ui/menu.tsx";

import { LocalTools } from "./local-tools.tsx";

const THEMES = [
  { value: "light", label: "Light", icon: <SunIcon /> },
  { value: "dark", label: "Dark", icon: <MoonIcon /> },
  { value: "system", label: "Same as device", icon: <DisplayIcon /> },
] as const satisfies { value: Theme; label: string; icon: ReactElement }[];

/** Opens from the foot of the navigation, or on a phone from the top of your own profile. */
export function AccountMenu() {
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const theme = useTheme();
  const me = useMe();
  const { person, features } = me;
  const { setShortcutsOpen } = useCompose();
  if (!person) return null;
  const { handle } = person;
  const leave = () => {
    signOut(me).catch(() =>
      toast("You’re still signed in. Check your connection.", undefined, "note"),
    );
  };
  return (
    <SharedMenu
      handle={accountMenu}
      side={isPhone ? "bottom" : "top"}
      align={isPhone ? "end" : "start"}
      className="w-56"
    >
      {() => (
        <>
          <MenuItem
            icon={<SmallPersonIcon />}
            onClick={() => void navigate({ to: "/$handle", params: { handle } })}
            className="max-tablet:hidden"
          >
            Profile
          </MenuItem>
          <MenuItem
            icon={<SmallSaveIcon />}
            onClick={() => void navigate({ to: "/saved" })}
            className="tablet:hidden"
          >
            Saved
          </MenuItem>
          <MenuItem icon={<ListsIcon />} onClick={() => void navigate({ to: "/lists" })}>
            Lists
          </MenuItem>
          <MenuItem icon={<SettingsIcon />} onClick={() => void navigate({ to: "/settings" })}>
            Settings
          </MenuItem>
          <MenuItem
            icon={<KeyboardIcon />}
            onClick={() => setShortcutsOpen(true)}
            detail={<Kbd>?</Kbd>}
            className="max-tablet:hidden"
          >
            Keyboard shortcuts
          </MenuItem>
          <MenuSeparator />
          <MenuChoice value={theme} onChange={setTheme} options={THEMES} />
          <MenuSeparator />
          {features.local && (
            <>
              <LocalTools />
              <MenuSeparator />
            </>
          )}
          <MenuItem icon={<LogOutIcon />} onClick={leave}>
            Sign out
          </MenuItem>
        </>
      )}
    </SharedMenu>
  );
}
