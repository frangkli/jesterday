import { useQueryClient } from "@tanstack/react-query";
import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { useReplyTo, useToggleSaved } from "#/features/feed/post-actions.tsx";
import { postLink } from "#/features/feed/row.tsx";
import { findPost } from "#/lib/cache.ts";
import { useMe } from "#/lib/me.ts";
import { scrollBehavior } from "#/lib/motion.ts";
import { useLike } from "#/lib/posts.ts";
import { useCompose } from "#/state/compose.tsx";

const OPEN = "[role=dialog]:not([data-toast]), [role=alertdialog], [role=menu]";

function isTyping(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  if (target.closest("input, textarea, [contenteditable=true]")) return true;
  // On a button of the composer, a letter is more likely the next word than a shortcut.
  const composer = target.closest("[data-composer]");
  return composer !== null && composer !== target;
}

function step(current: HTMLElement | null, by: 1 | -1) {
  const rows = [...document.querySelectorAll<HTMLElement>("[data-row]")];
  // Starts from the first post on screen, not from the top of the list.
  const next = current
    ? rows[rows.indexOf(current) + by]
    : rows.find((row) => row.getBoundingClientRect().bottom > 80);
  next?.focus({ preventScroll: true, focusVisible: true });
  next?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
}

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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (isTyping(event.target) || document.querySelector(OPEN)) return;

      const current = document.activeElement?.closest<HTMLElement>("[data-row]") ?? null;
      const post = findPost(client, current?.dataset.post ?? "");
      const actions: Record<string, (() => void) | undefined | false> = {
        j: () => step(current, 1),
        k: () => step(current, -1),
        n: me !== null && (() => compose.open()),
        "?": () => compose.setShortcutsOpen(true),
        "/": () => document.querySelector<HTMLElement>("[data-search]")?.focus(),
        l: post && (() => like(post)),
        s: post && (() => toggleSaved(post)),
        r: post && (() => replyTo(post)),
        Enter: post && event.target === current && (() => void router.navigate(postLink(post))),
        // The pages with an arrow back. Search has none, but you leave it the same way.
        Escape: () => {
          const back = document.querySelector<HTMLElement>("[data-back]");
          if (back) back.click();
          else if (canGoBack && router.latestLocation.pathname === "/search") router.history.back();
        },
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  });
}
