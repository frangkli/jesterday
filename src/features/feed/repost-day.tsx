import { useState } from "react";

import { DateMenu } from "#/features/composer/date-menu.tsx";
import { defaultDue } from "#/shared/schedule.ts";

import type { RepostOptions } from "./post-actions.tsx";
import { useRepostOn } from "./use-repost-on.ts";

interface RepostDayProps extends RepostOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Another day for a repost, chosen as it is for a post. */
export default function RepostDay({ post, button, ...menu }: RepostDayProps) {
  const [day, setDay] = useState(() => defaultDue(new Date()));
  const repostOn = useRepostOn();
  return (
    <DateMenu
      {...menu}
      value={day}
      onChange={setDay}
      onDone={(due) => repostOn(post, due)}
      doneLabel="Repost"
      anchor={button}
      align="start"
      below={{ side: 4, align: -8 }}
      above={{ side: 4, align: -8 }}
      // The post it belongs to is still above it, so it may lie over the button.
      mayCover
      returnTo={() => button.current}
    />
  );
}
