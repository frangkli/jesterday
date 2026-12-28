import { useQueryClient } from "@tanstack/react-query";
import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { useReplyTo, useToggleSaved } from "#/features/feed/post-actions.tsx";
import { postLink } from "#/features/feed/row.tsx";
import { findPost } from "#/lib/cache.ts";
import { useMe } from "#/lib/me.ts";
import { scrollBehavior } from "#/lib/motion.ts";
import { useLike } from "#/lib/posts.ts";
import { useCompose } from "#/state/compose.tsx";

const OPEN = "[role=dialog]:not([data-toast]), [role=alertdialog], [role=menu]";
/** How long G waits for the key after it. */
const CHORD_MS = 1_200;

function isTyping(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  if (target.closest("input, textarea, [contenteditable=true]")) return true;
  // On a button of the composer, a letter is more likely the next word than a shortcut.
  const composer = target.closest("[data-composer]");
  return composer !== null && composer !== target;
}

const isOnScreen = (element: Element) => {
  const { top, bottom } = element.getBoundingClientRect();
  // Under the header it can't be seen.
  return bottom > 80 && top < innerHeight;
};

/**
 * Selects the post before or after wherever the keyboard is. When that has been scrolled out of
 * sight, it starts again with the first post on screen instead of jumping back there.
 */
function step(by: 1 | -1, isHeld: boolean) {
  const rows = [...document.querySelectorAll<HTMLElement>("[data-row][data-post]")];
  const from = document.querySelector<HTMLElement>("main :focus");
  const follows = (row: Element) =>
    from !== null &&
    !row.contains(from) &&
    (from.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  let next = rows.find(isOnScreen);
  if (from && isOnScreen(from)) {
    if (rows.includes(from) && !from.matches(":focus-visible")) {
      // A mouse left it on a post without a mark. That one comes first, and gets one by a new start.
      from.blur();
      next = from;
    } else if (by > 0) next = rows.find(follows);
    else next = rows.findLast((row) => !follows(row) && !row.contains(from));
  }
  next?.focus({ preventScroll: true, focusVisible: true });
  next?.scrollIntoView({ block: "nearest", behavior: isHeld ? "instant" : scrollBehavior() });
}

const click = (selector: string, within: ParentNode | null = document) =>
  within?.querySelector<HTMLElement>(selector)?.click();

/** Keys that work on the whole page. They stay out of the way of fields, menus and dialogs. */
export function useShortcuts() {
  const client = useQueryClient();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const compose = useCompose();
  const like = useLike();
  const toggleSaved = useToggleSaved();
  const replyTo = useReplyTo();
  const { person: me } = useMe();
  /** When G was pressed. The next key says where to go. */
  const chordAt = useRef(-Infinity);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (isTyping(event.target) || document.querySelector(OPEN)) return;

      const current = document.activeElement?.closest<HTMLElement>("[data-row]") ?? null;
      const post = findPost(client, current?.dataset.post ?? "");
      const save = post && (() => toggleSaved(post));
      const actions: Record<string, (() => void) | undefined | false> = {
        j: () => step(1, event.repeat),
        k: () => step(-1, event.repeat),
        n: me !== null && (() => compose.open()),
        g: () => {
          chordAt.current = event.timeStamp;
        },
        ".": () => click("[data-show-new]"),
        "?": () => compose.setShortcutsOpen(true),
        "/": () => {
          const field = document.querySelector<HTMLElement>("[data-search]");
          if (field) field.focus();
          else void router.navigate({ to: "/search" });
        },
        l: post && (() => like(post)),
        s: save,
        b: save,
        r: post && (() => replyTo(post)),
        t: post && (() => click("[data-repost]", current)),
        o: post && (() => click("[data-photo]", current)),
        Enter: post && event.target === current && (() => void router.navigate(postLink(post))),
        // The pages with an arrow back. Search has none, but you leave it the same way.
        Escape: () => {
          const back = document.querySelector<HTMLElement>("[data-back]");
          if (back) back.click();
          else if (canGoBack && router.latestLocation.pathname === "/search") router.history.back();
          else current?.blur();
        },
      };
      const places: Record<string, (() => Promise<void>) | undefined> = {
        h: () => router.navigate({ to: "/" }),
        f: () => router.navigate({ to: "/", search: { feed: "following" } }),
        e: async () => {
          await router.navigate({ to: "/search" });
          // The field there takes the keyboard, and would swallow the next G. For typing there is "/".
          document.querySelector<HTMLElement>("[data-search]")?.blur();
        },
        ...(me && {
          n: () => router.navigate({ to: "/notifications" }),
          t: () => router.navigate({ to: "/scheduled" }),
          b: () => router.navigate({ to: "/saved" }),
          i: () => router.navigate({ to: "/lists" }),
          p: () => router.navigate({ to: "/$handle", params: { handle: me.handle } }),
          s: () => router.navigate({ to: "/settings" }),
        }),
      };
      const isChord = event.timeStamp - chordAt.current < CHORD_MS;
      chordAt.current = -Infinity;
      const action = (isChord ? places : actions)[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  });
}
