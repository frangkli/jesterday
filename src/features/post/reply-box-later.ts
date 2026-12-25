import { lazyRouteComponent } from "@tanstack/react-router";

/**
 * With everything it takes to write, which readers do without. Not `lazy` from React, which leaves
 * its place empty for a third of a second even when all of it is here. See member-overlays.tsx.
 */
export const ReplyBox = lazyRouteComponent(() => import("./reply-box.tsx"));
