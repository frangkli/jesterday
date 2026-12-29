import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { AddButtons } from "#/features/composer/add-buttons.tsx";
import { addFiles } from "#/features/composer/add-files.ts";
import { Attachments } from "#/features/composer/attachments.tsx";
import { DescribeDialog, type Describing } from "#/features/composer/describe-dialog.tsx";
import { DropHint } from "#/features/composer/drop-hint.tsx";
import { GifDialog } from "#/features/composer/gif-dialog.tsx";
import { LinkPreview } from "#/features/composer/link-preview.tsx";
import { Remaining } from "#/features/composer/small.tsx";
import { Unfold } from "#/features/composer/unfold.tsx";
import { useFiles } from "#/features/composer/use-files.ts";
import { WritingField } from "#/features/composer/writing-field.tsx";
import { PartWords } from "#/features/feed/part-words.tsx";
import { PostText } from "#/features/feed/post-text.tsx";
import { PostHeader } from "#/features/feed/post.tsx";
import { cn } from "#/lib/cn.ts";
import { withMod } from "#/lib/keys.ts";
import { useMe } from "#/lib/me.ts";
import { quick } from "#/lib/motion.ts";
import type { PlainPost } from "#/shared/contract.ts";
import { isBlank } from "#/shared/text.ts";
import { lastLink, remainingIn, withAttachment } from "#/state/draft.ts";
import { readReply, updateReply, useReplyDraft } from "#/state/reply-drafts.ts";
import { AutoHeight } from "#/ui/auto-height.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";
import { createDialog } from "#/ui/dialog-handle.ts";

import { useSendReply } from "./use-send-reply.ts";

interface ReplyFormProps {
  post: PlainPost;
  /** `page` is one line under the post until you use it. The others are in a dialog. */
  place: "page" | "dialog" | "screen";
  onSent?: () => void;
}

/** Replies are the one thing here that isn't scheduled, so the button says so. */
export function ReplyForm({ post, place, onSent }: ReplyFormProps) {
  const { person: me } = useMe();
  const draft = useReplyDraft(post.id);
  const [isFocused, setFocused] = useState(false);
  const [describer] = useState(() => createDialog<Describing>());
  const [gifs] = useState(() => createDialog<true>());
  const field = useRef<HTMLTextAreaElement>(null);
  const isOnPage = place === "page";
  const { isWaiting, send } = useSendReply(post, { isOnPage, field, onSent });

  const { text, media, closedLink } = draft;
  const remaining = remainingIn(text);
  const hasWords = !isBlank(text);
  const canSend = (hasWords || media.length > 0) && remaining >= 0 && !isWaiting;
  const isActive = !isOnPage || isFocused || hasWords || media.length > 0;
  const link = media.length === 0 ? lastLink(text) : null;
  const update = (changes: Partial<typeof draft>) => updateReply(post.id, () => changes);

  useEffect(() => {
    if (!isOnPage) field.current?.focus();
  }, [isOnPage]);

  const add = (chosen: File[]) =>
    void addFiles(chosen, {
      read: () => readReply(post.id).media,
      set: (next) => {
        update({ media: next });
        field.current?.focus();
      },
      onChange: (key, changes) =>
        updateReply(post.id, (now) => ({ media: withAttachment(now.media, key, changes) })),
    });
  const { isOver, handlers } = useFiles(add);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && withMod(event)) {
      event.preventDefault();
      if (canSend) void send();
    } else if (event.key === "Escape" && isOnPage) field.current?.blur();
  };

  if (!me) return null;
  const first = post.author.id === me.id ? "yourself" : post.author.name.split(" ")[0];

  const words = (
    <div className={cn("min-w-0 grow basis-0", isOnPage && "self-center")}>
      <WritingField
        ref={field}
        data-reply-field={post.id}
        value={text}
        onChange={(next) => update({ text: next })}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={onKeyDown}
        readOnly={isWaiting}
        placeholder={`Reply to ${first}`}
        label="Your reply"
        room={isOnPage || media.length > 0 ? undefined : 3.75}
        className={isOnPage ? "text-15 touch:text-16" : "text-16"}
      />
      <AnimatePresence initial={false}>
        {media.length > 0 && (
          <Unfold key="media">
            <Attachments
              media={media}
              onChange={(next) => {
                update({ media: next });
                // The button that took the last one away is gone as well.
                if (next.length === 0) field.current?.focus();
              }}
              onDescribe={(key) => describer.openWithPayload({ key })}
            />
          </Unfold>
        )}
        {link && link !== closedLink && (
          <LinkPreview key="link" url={link} onClose={() => update({ closedLink: link })} />
        )}
      </AnimatePresence>
    </div>
  );

  const tools = (
    <>
      <div className={cn(isOnPage && "max-tablet:-ml-2")}>
        <AddButtons
          media={media}
          disabled={isWaiting}
          onFiles={add}
          onGif={() => gifs.openWithPayload(true)}
        />
      </div>
      <span className="ml-auto flex items-center gap-3">
        <Remaining value={remaining} />
        <Button
          type="submit"
          variant={canSend ? "solid" : "outline"}
          disabled={!canSend}
          focusableWhenDisabled={false}
          className="data-disabled:bg-fill data-disabled:shadow-none max-tablet:rounded-[10px] touch:h-11 touch:text-15"
        >
          {isWaiting ? "Uploading…" : "Reply now"}
        </Button>
      </span>
    </>
  );

  const form = {
    onSubmit: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      if (canSend) void send();
    },
    ...handlers,
  };
  const dialogs = (
    <>
      <DescribeDialog
        handle={describer}
        media={media}
        onDescribe={(key, alt) => update({ media: withAttachment(media, key, { alt }) })}
      />
      <GifDialog handle={gifs} onPick={(gif) => update({ media: [gif] })} />
    </>
  );

  if (!isOnPage) {
    const body = (
      <>
        <Answered post={post} />
        <div className="flex gap-3 px-4 pb-3">
          <Avatar person={me} size={40} />
          <div className="min-w-0 grow pt-2">{words}</div>
        </div>
      </>
    );
    return (
      <form {...form} className="relative flex min-h-0 grow flex-col">
        {place === "screen" ? (
          <div className="min-h-0 grow overflow-y-auto overscroll-contain">{body}</div>
        ) : (
          <AutoHeight>{body}</AutoHeight>
        )}
        <div className="flex items-center p-1.5 max-tablet:border-t max-tablet:border-line max-tablet:py-2 max-tablet:pr-4 max-tablet:pb-[max(--spacing(2),var(--safe-bottom))]">
          {tools}
        </div>
        <DropHint show={isOver} />
        {dialogs}
      </form>
    );
  }
  return (
    <form {...form} className="relative border-y border-line max-tablet:mx-4">
      <AutoHeight>
        <div className="flex gap-x-3 gap-y-2 py-3 max-tablet:flex-wrap">
          <Avatar person={me} size={40} />
          {words}
          {/* Comes when there is something to do with it. On a phone it gets a row of its own. */}
          <m.div
            initial={false}
            animate={{ opacity: isActive ? 1 : 0 }}
            transition={quick}
            // The keyboard stays in the text, or this would go before it was pressed.
            onMouseDown={(event) => event.preventDefault()}
            className={cn(
              "flex items-center gap-2 self-end max-tablet:w-full",
              !isActive && "pointer-events-none max-tablet:hidden",
            )}
          >
            {tools}
          </m.div>
        </div>
      </AutoHeight>
      <DropHint show={isOver} />
      {dialogs}
    </form>
  );
}

/** What is being answered. A line leads from its author's photo to yours. */
function Answered({ post }: { post: PlainPost }) {
  const [part] = post.parts;
  return (
    <div inert className="relative flex gap-3 px-4 pt-1 pb-5 max-tablet:pt-2">
      <span className="absolute top-12 -bottom-1 left-8.75 w-0.5 rounded-t-full bg-ring-strong" />
      <Avatar person={post.author} size={40} />
      <div className="min-w-0 grow">
        <PostHeader post={post} />
        <div className="line-clamp-6">
          {part?.text ? (
            <PostText>{part.text}</PostText>
          ) : (
            <span className="text-15 text-ink-2">
              <PartWords part={part} />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
