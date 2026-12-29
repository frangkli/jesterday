import { lazyRouteComponent } from "@tanstack/react-router";
import { Suspense, useState } from "react";

import { SharedMenu } from "#/ui/menu.tsx";

import { MoreItems } from "./more-items.tsx";
import { moreMenu, type RepostOptions, repostMenu } from "./post-actions.tsx";
import { RepostItems } from "./repost-items.tsx";

/** It has the calendar in it, which readers never see. Fetched early in member-overlays.tsx. */
export const RepostDay = lazyRouteComponent(() => import("./repost-day.tsx"));

/** The menus under every post, once for the whole page. */
export function PostMenus() {
  const [choosing, setChoosing] = useState<RepostOptions | null>(null);
  const [isChoosing, setIsChoosing] = useState(false);
  return (
    <>
      <SharedMenu handle={repostMenu} alignOffset={-8} className="min-w-64">
        {(options) =>
          options && (
            <RepostItems
              key={options.post.id}
              post={options.post}
              onChooseDay={() => {
                setChoosing(options);
                setIsChoosing(true);
              }}
            />
          )
        }
      </SharedMenu>
      <SharedMenu handle={moreMenu} align="end" alignOffset={-8}>
        {(options) => options && <MoreItems key={options.post.id} {...options} />}
      </SharedMenu>
      {choosing && (
        <Suspense>
          <RepostDay
            key={choosing.post.id}
            {...choosing}
            open={isChoosing}
            onOpenChange={setIsChoosing}
          />
        </Suspense>
      )}
    </>
  );
}
