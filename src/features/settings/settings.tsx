import { Link, type LinkProps } from "@tanstack/react-router";

import { EditProfileButton } from "#/features/people/edit-profile-button.tsx";
import { useMe } from "#/lib/me.ts";
import { useCompose } from "#/state/compose.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { ChevronRightIcon } from "#/ui/icons.tsx";
import { Kbd } from "#/ui/kbd.tsx";
import { TitleHeader } from "#/ui/page-header.tsx";

import { Appearance } from "./appearance.tsx";
import { Section } from "./section.tsx";

export function Settings() {
  const { setShortcutsOpen } = useCompose();
  return (
    <>
      <TitleHeader title="Settings" back />
      <Section title="You">
        <You />
        <SettingsLink to="/settings/account" words="Your data, or delete your account">
          Account
        </SettingsLink>
      </Section>
      <Section title="Appearance">
        <Appearance />
      </Section>
      <Section title="What stays out of your feeds">
        <SettingsLink to="/settings/muted">Muted people</SettingsLink>
        <SettingsLink to="/settings/words">Muted words</SettingsLink>
        <SettingsLink to="/settings/blocked">Blocked people</SettingsLink>
      </Section>
      <Section title="Help">
        <SettingsLink to="/about">How it works</SettingsLink>
        <button
          type="button"
          onClick={() => setShortcutsOpen(true)}
          className={`${rowClass} max-tablet:hidden`}
        >
          <span className="grow text-left">Keyboard shortcuts</span>
          <Kbd>?</Kbd>
        </button>
      </Section>
    </>
  );
}

const rowClass =
  "-mx-2 flex min-h-11 w-[calc(100%+--spacing(4))] items-center gap-4 rounded-lg px-2 text-15 select-none hover:bg-fill";

interface SettingsLinkProps {
  to: LinkProps["to"];
  words?: string;
  children: string;
}

const SettingsLink = ({ to, words, children }: SettingsLinkProps) => (
  <Link to={to} className={rowClass}>
    <span className="grow">{children}</span>
    {words && <span className="truncate text-14 text-ink-3 max-tablet:hidden">{words}</span>}
    <ChevronRightIcon className="-mr-1.25 shrink-0 text-ink-3" />
  </Link>
);

function You() {
  const { person } = useMe();
  if (!person) return null;
  return (
    <div className="flex items-center gap-3 py-2">
      <Avatar person={person} size={40} />
      <span className="min-w-0 grow">
        <span dir="auto" className="block truncate text-left text-15 font-medium">
          {person.name}
        </span>
        <span className="block truncate text-14 text-ink-3">@{person.handle}</span>
      </span>
      <EditProfileButton />
    </div>
  );
}
