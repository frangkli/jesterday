import { useLocation } from "@tanstack/react-router";
import * as m from "motion/react-m";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { withMod } from "#/lib/keys.ts";
import { useMe } from "#/lib/me.ts";
import { quick } from "#/lib/motion.ts";
import { useReply } from "#/lib/posts.ts";
import type { PlainPost, ReplyPolicy } from "#/shared/contract.ts";
import { MAX_WEIGHT, weightedLength } from "#/shared/text.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";
import { Count } from "#/ui/count.tsx";

const CLOSED: Record<ReplyPolicy, string> = {
  everyone: "You can’t reply to this.",
  following: "Only people the author follows can reply.",
  mentioned: "Only people mentioned in the post can reply.",
};

/** The number of letters left shows from here on. */
const NEARLY_FULL = 40;

/** Replies are the one thing here that isn't scheduled, so the button says so. */
export function ReplyBox({ post }: { post: PlainPost }) {
  const { person: me } = useMe();
  const { state } = useLocation();
  const reply = useReply();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const remaining = MAX_WEIGHT - weightedLength(text);
  const ready = text.trim().length > 0 && remaining >= 0;

  // Someone pressed Reply on the way here.
  useEffect(() => {
    if (state.reply) field.current?.focus({ preventScroll: true });
  }, [state.reply]);

  if (!me) return null;
  if (!post.canReply)
    return (
      <p className="border-y border-line py-3.5 text-14 text-ink-3 max-tablet:mx-4">
        {CLOSED[post.replyPolicy]}
      </p>
    );

  const send = () => {
    if (!ready) return;
    // If it doesn't arrive, the words come back, unless there are new ones by then.
    reply(post, { text: text.trim(), media: [] }, () => setText((now) => now || text));
    setText("");
    field.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && withMod(event)) {
      event.preventDefault();
      send();
    } else if (event.key === "Escape") {
      field.current?.blur();
    }
  };

  const first = post.author.id === me.id ? "yourself" : post.author.name.split(" ")[0];
  return (
    <div className="flex gap-3 border-y border-line py-3 max-tablet:mx-4">
      <Avatar person={me} size={40} />
      <div className="grid min-w-0 grow grid-cols-[minmax(0,1fr)] self-center">
        {/* The hidden copy sets the height, so the field grows with the text. */}
        <span
          aria-hidden
          className="invisible col-start-1 row-start-1 text-15 wrap-anywhere whitespace-pre-wrap max-tablet:text-16"
        >
          {text}{" "}
        </span>
        <textarea
          ref={field}
          data-reply-field={post.id}
          value={text}
          rows={1}
          placeholder={`Reply to ${first}`}
          aria-label="Your reply"
          onChange={(event) => setText(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
          className="col-start-1 row-start-1 w-full min-w-0 resize-none overflow-hidden bg-transparent text-15 wrap-anywhere outline-none max-tablet:text-16"
        />
      </div>
      {remaining <= NEARLY_FULL && (
        <span
          className={cn("mb-2.5 self-end text-13", remaining < 0 ? "text-liked" : "text-ink-3")}
        >
          <Count value={Math.abs(remaining)} />
          {remaining < 0 && " over"}
        </span>
      )}
      {/* Comes when there is something to do with it. Everything else here waits, so it says now. */}
      <m.div
        initial={false}
        animate={{ opacity: focused || text ? 1 : 0 }}
        transition={quick}
        className={cn("mb-0.5 self-end", !focused && !text && "pointer-events-none")}
      >
        <Button
          variant={ready ? "solid" : "outline"}
          disabled={!ready}
          focusableWhenDisabled={false}
          onClick={send}
          className="data-disabled:bg-fill data-disabled:shadow-none"
        >
          Reply now
        </Button>
      </m.div>
    </div>
  );
}
