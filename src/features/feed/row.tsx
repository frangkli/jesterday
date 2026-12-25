import { useRouter } from "@tanstack/react-router";
import { type MouseEvent, type ReactNode, useRef } from "react";

import { cn } from "#/lib/cn.ts";
import { useSeen } from "#/lib/seen.ts";
import type { PlainPost } from "#/shared/contract.ts";

/** Where a post lives. Use it in links and with the router's `navigate`. */
export const postLink = ({ id, author }: Pick<PlainPost, "id" | "author">) =>
  ({ to: "/$handle/post/$postId", params: { handle: author.handle, postId: id } }) as const;

/** How long a mouse rests on a post before its page is fetched in advance. */
const REST_MS = 120;

/** The room a row takes, and the line that ends it: it starts and stops where the text does. */
export const rowFrame =
  "relative -mx-3 flex gap-3 px-3 pt-4 pb-2 max-tablet:mx-0 max-tablet:px-4 max-tablet:pt-3.5 after:absolute after:right-3 after:bottom-0 after:left-16 after:h-px after:bg-line max-tablet:after:right-4 max-tablet:after:left-17";

interface RowProps {
  children: ReactNode;
  /** The post that opens, and that keyboard shortcuts act on. */
  post?: PlainPost;
  label: string;
  className?: string;
}

/** The frame every row in a feed shares: keyboard target, padding and the line that ends it. */
export function Row({ children, post, label, className }: RowProps) {
  const router = useRouter();
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const row = useRef<HTMLElement>(null);
  useSeen(row, post?.id);

  /** Links and buttons inside do their own thing, and selecting text isn't a click. */
  const isOnRow = ({ target, currentTarget }: MouseEvent) =>
    target instanceof Element &&
    currentTarget.contains(target) &&
    !target.closest("a, button, input, textarea, video, [role=menu]") &&
    !getSelection()?.toString();

  const open = (event: MouseEvent, inNewTab: boolean) => {
    if (!post || !isOnRow(event)) return;
    if (inNewTab) window.open(router.buildLocation(postLink(post)).href, "_blank", "noopener");
    else void router.navigate(postLink(post));
  };

  return (
    <article
      ref={row}
      data-post={post?.id}
      data-row
      tabIndex={0}
      aria-label={label}
      onClick={(event) => open(event, event.ctrlKey || event.metaKey)}
      onAuxClick={(event) => {
        if (event.button === 1) open(event, true);
      }}
      onMouseDown={(event) => {
        // Otherwise the middle button starts scrolling the page.
        if (event.button === 1 && post && isOnRow(event)) event.preventDefault();
      }}
      // Moved onto it, not scrolled past under a mouse that holds still.
      onPointerMove={({ pointerType }) => {
        if (!post || pointerType !== "mouse") return;
        rest.current ??= setTimeout(() => void router.preloadRoute(postLink(post)), REST_MS);
      }}
      onPointerLeave={() => {
        clearTimeout(rest.current);
        rest.current = undefined;
      }}
      className={cn(
        // How far a strip of photos may go beyond the text: as wide as the header, or as the phone.
        "[--bleed-left:52px] max-tablet:[--bleed-left:68px] max-tablet:[--bleed-right:16px]",
        "row scroll-mt-16 scroll-mb-24 rounded-xl max-tablet:rounded-none",
        rowFrame,
        className,
      )}
    >
      {children}
    </article>
  );
}
