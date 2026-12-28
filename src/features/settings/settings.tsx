import { Link, type LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { EditProfileButton } from "#/features/people/edit-profile-button.tsx";
import { useMe } from "#/lib/me.ts";
import { useCompose } from "#/state/compose.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { ChevronRightIcon } from "#/ui/icons.tsx";
import { Kbd } from "#/ui/kbd.tsx";
import { TitleHeader } from "#/ui/page-header.tsx";

import { Appearance } from "./appearance.tsx";

export function Settings() {
  const { setShortcutsOpen } = useCompose();
  return (
    <>
      <TitleHeader title="Settings" back />
      <Section title="You">
        <You />
        <Place to="/settings/account" words="Your data, or delete your account">
          Account
        </Place>
      </Section>
      <Section title="Appearance">
        <Appearance />
      </Section>
      <Section title="What stays out of your feeds">
        <Place to="/settings/muted">Muted people</Place>
        <Place to="/settings/words">Muted words</Place>
        <Place to="/settings/blocked">Blocked people</Place>
      </Section>
      <Section title="Help">
        <Place to="/about">How it works</Place>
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

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="pt-7.5 max-tablet:px-4 max-tablet:pt-6">
    <h2 className="mb-1.5 text-14 font-strong">{title}</h2>
    {children}
  </section>
);

const rowClass =
  "-mx-2 flex min-h-11 w-[calc(100%+--spacing(4))] items-center gap-4 rounded-lg px-2 text-15 select-none hover:bg-fill";

interface PlaceProps {
  to: LinkProps["to"];
  words?: string;
  children: string;
}

const Place = ({ to, words, children }: PlaceProps) => (
  <Link to={to} className={rowClass}>
    <span className="grow">{children}</span>
    {words && <span className="truncate text-14 text-ink-3 max-tablet:hidden">{words}</span>}
    <ChevronRightIcon className="-mr-1 shrink-0 text-ink-3" />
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
