import { Link } from "@tanstack/react-router";

import { cn } from "#/lib/cn.ts";
import { useMe } from "#/lib/me.ts";
import { useIsKeyboardOpen } from "#/lib/use-keyboard.ts";
import { useCompose } from "#/state/compose.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { Count } from "#/ui/count.tsx";
import { PlusIcon } from "#/ui/icons.tsx";

import { UnreadDot, useDestinations, useHomeClick, useIsCurrent } from "./nav.tsx";
import { SignInLink } from "./sign-in-link.tsx";

/** Floats over the feed. The page fades out behind it, so posts never sit under the icons. */
export function PhoneBar() {
  const compose = useCompose();
  const { person } = useMe();
  const isCurrent = useIsCurrent();
  const onHome = useHomeClick();
  const isKeyboardOpen = useIsKeyboardOpen();
  // Saved is in the menu on your profile, which leaves room for fingers here.
  const destinations = useDestinations().filter(({ label }) => label !== "Saved");

  return (
    <div
      // It would stand on top of the keyboard, over what someone is writing about.
      inert={isKeyboardOpen}
      className="phone-bar pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center gap-2 bg-linear-to-t from-page from-68% to-transparent px-4 pt-8 pb-[max(--spacing(3),env(safe-area-inset-bottom))] transition-transform duration-260 ease-out inert:translate-y-full inert:duration-0 tablet:hidden"
    >
      <nav
        aria-label="Main"
        className="pointer-events-auto flex h-14 min-w-0 items-center rounded-full bg-floating/85 px-1.5 shadow-floating backdrop-blur-xl backdrop-saturate-150"
      >
        {destinations.map((destination) => {
          const { label, link, icon: Icon, count } = destination;
          const current = isCurrent(destination);
          return (
            <Link
              key={label}
              {...link}
              aria-label={count > 0 ? `${label}, ${count}` : label}
              aria-current={current ? "page" : undefined}
              onClick={onHome(destination)}
              className={cn(
                "press relative flex h-11 w-13 min-w-0 items-center justify-center rounded-full active:scale-92! data-pressed:text-ink data-pressed:opacity-100",
                current ? "text-ink [--icon-cut:var(--floating)]" : "text-ink-2",
              )}
            >
              {label === "Profile" && person ? (
                <span
                  className={cn(
                    "rounded-full transition-shadow duration-140",
                    current && "shadow-[0_0_0_1.5px_var(--floating),0_0_0_3px_var(--ink)]",
                  )}
                >
                  <Avatar person={person} size={24} />
                </span>
              ) : (
                <Icon filled={current} className="size-5.5" strokeWidth={1.45} />
              )}
              {label === "Notifications" && count > 0 && (
                <UnreadDot className="[--behind:var(--floating)]" />
              )}
              {label === "Scheduled" && count > 0 && (
                <Count
                  value={count}
                  className="absolute top-1.5 left-[calc(50%+--spacing(3.25))] text-11 font-medium"
                />
              )}
            </Link>
          );
        })}
      </nav>
      {person ? (
        <button
          type="button"
          aria-label="New post"
          onClick={() => compose.open()}
          className="press pointer-events-auto flex size-14 shrink-0 items-center justify-center rounded-full bg-solid text-on-solid shadow-floating active:scale-94!"
        >
          <PlusIcon className="size-5.5" />
        </button>
      ) : (
        <SignInLink className="press pointer-events-auto flex h-14 shrink-0 items-center rounded-full bg-solid px-6 text-15 font-medium text-on-solid shadow-floating">
          Sign in
        </SignInLink>
      )}
    </div>
  );
}
