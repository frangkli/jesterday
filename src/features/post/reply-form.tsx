import { useNavigate } from "@tanstack/react-router";
import * as m from "motion/react-m";
import {
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { addFiles } from "#/features/composer/add-files.ts";
import { Attachments } from "#/features/composer/attachments.tsx";
import { DescribeDialog, type Describing } from "#/features/composer/describe-dialog.tsx";
import { GifDialog } from "#/features/composer/gif-dialog.tsx";
import { LinkPreview } from "#/features/composer/link-preview.tsx";
import { Remaining } from "#/features/composer/small.tsx";
import { WritingField } from "#/features/composer/writing-field.tsx";
import { PostText } from "#/features/feed/post-text.tsx";
import { MediaWords, PostHeader } from "#/features/feed/post.tsx";
import { postLink } from "#/features/feed/row.tsx";
import { cn } from "#/lib/cn.ts";
import { withMod } from "#/lib/keys.ts";
import { useMe } from "#/lib/me.ts";
import { ACCEPTED, settled } from "#/lib/media/uploads.ts";
import { quick } from "#/lib/motion.ts";
import { useReply } from "#/lib/posts.ts";
import { explain } from "#/lib/query-client.ts";
import type { PlainPost } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { LIMITS } from "#/shared/limits.ts";
import { isBlank } from "#/shared/text.ts";
import { useCompose } from "#/state/compose.tsx";
import { lastLink, remainingIn, withAttachment } from "#/state/draft.ts";
import { EMPTY_REPLY, readReply, updateReply, useReplyDraft } from "#/state/reply-drafts.ts";
import { AutoHeight } from "#/ui/auto-height.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { Button, IconButton } from "#/ui/button.tsx";
import { createDialog } from "#/ui/dialog-handle.ts";
import { GifIcon, PhotoIcon } from "#/ui/icons.tsx";
import { toast } from "#/ui/toast.ts";
import { Tooltip } from "#/ui/tooltip.tsx";

/** The number of letters left shows from here on. */
const NEARLY_FULL = 40;

interface ReplyFormProps {
  post: PlainPost;
  /** `page` is one line under the post until you use it. The others are in a dialog. */
  place: "page" | "dialog" | "screen";
  onSent?: () => void;
}

/** Replies are the one thing here that isn't scheduled, so the button says so. */
export function ReplyForm({ post, place, onSent }: ReplyFormProps) {
  const { person: me, features } = useMe();
  const { setAnswering } = useCompose();
  const navigate = useNavigate();
  const reply = useReply();
  const draft = useReplyDraft(post.id);
  const [isFocused, setFocused] = useState(false);
  const [isWaiting, setWaiting] = useState(false);
  const [describer] = useState(() => createDialog<Describing>());
  const [gifs] = useState(() => createDialog<true>());
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const isOnPage = place === "page";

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

  if (!me) return null;

  const send = async () => {
    if (!canSend) return;
    const unsaved = media.filter(({ saved }) => !saved).map(({ key }) => key);
    if (unsaved.length > 0) {
      setWaiting(true);
      await settled(unsaved);
      setWaiting(false);
      // Whoever closed it meanwhile didn't want to send it any more.
      if (!field.current) return;
    }
    const written = readReply(post.id);
    const files = written.media.flatMap(({ saved, alt }) => (saved ? [{ ...saved, alt }] : []));
    if (files.length < written.media.length) {
      toast("Something didn’t upload. Try it again or remove it.", undefined, "note");
      return;
    }
    const answer = { id: newId(), text: text.trim(), media: files, noLink: link === closedLink };
    reply(post, answer, (error) => {
      // What was written comes back, unless there is something new by then.
      updateReply(post.id, (now) => (now.text || now.media.length > 0 ? {} : written));
      const words = explain(error, "Your reply didn’t go out. Check your connection.");
      toast(
        words,
        isOnPage ? undefined : { label: "Open", onClick: () => setAnswering(post) },
        "note",
      );
    });
    update(EMPTY_REPLY);
    if (isOnPage) field.current?.focus();
    else
      toast(`Replied to ${post.author.name}`, {
        label: "View",
        onClick: () => void navigate(postLink(post)),
      });
    onSent?.();
  };

  const add = (chosen: File[]) => {
    void addFiles(
      chosen,
      media,
      (added) => {
        updateReply(post.id, (now) => ({ media: [...now.media, ...added] }));
        field.current?.focus();
      },
      (key, saved) =>
        updateReply(post.id, (now) => ({ media: withAttachment(now.media, key, { saved }) })),
    );
    if (picker.current) picker.current.value = "";
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && withMod(event)) {
      event.preventDefault();
      void send();
    } else if (event.key === "Escape" && isOnPage) field.current?.blur();
  };

  const onPaste = (event: ClipboardEvent) => {
    const pasted = [...event.clipboardData.files];
    if (pasted.length === 0) return;
    event.preventDefault();
    add(pasted);
  };

  const drop = {
    onDragOver: (event: DragEvent) => {
      if (event.dataTransfer.types.includes("Files")) event.preventDefault();
    },
    onDrop: (event: DragEvent) => {
      if (event.dataTransfer.files.length === 0) return;
      event.preventDefault();
      add([...event.dataTransfer.files]);
    },
  };

  const canAdd =
    media.length < LIMITS.mediaPerPart && media.every(({ shown }) => shown.kind === "image");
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
        onPaste={onPaste}
        readOnly={isWaiting}
        placeholder={`Reply to ${first}`}
        label="Your reply"
        className={cn(
          isOnPage ? "text-15 max-tablet:text-16" : "text-16",
          !isOnPage && media.length === 0 && "min-h-15",
        )}
      />
      {media.length > 0 && (
        <Attachments
          media={media}
          onChange={(next) => update({ media: next })}
          onDescribe={(key) => describer.openWithPayload({ key })}
        />
      )}
      {link && link !== closedLink && (
        <LinkPreview url={link} onClose={() => update({ closedLink: link })} />
      )}
    </div>
  );

  const tools = (
    <>
      <input
        ref={picker}
        type="file"
        accept={ACCEPTED}
        multiple
        hidden
        onChange={(event) => add([...(event.target.files ?? [])])}
      />
      <Tooltip label="Photo or video">
        <IconButton
          label="Add a photo or video"
          disabled={!canAdd || isWaiting}
          onClick={() => picker.current?.click()}
          className={cn(isOnPage && "max-tablet:-ml-2")}
        >
          <PhotoIcon />
        </IconButton>
      </Tooltip>
      {features.klipyKey && (
        <Tooltip label="GIF">
          <IconButton
            label="Add a GIF"
            disabled={media.length > 0 || isWaiting}
            onClick={() => gifs.openWithPayload(true)}
          >
            <GifIcon />
          </IconButton>
        </Tooltip>
      )}
      <span className="ml-auto flex items-center gap-3">
        {remaining <= NEARLY_FULL && <Remaining value={remaining} />}
        <Button
          type="submit"
          variant={canSend ? "solid" : "outline"}
          disabled={!canSend}
          focusableWhenDisabled={false}
          className="data-disabled:bg-fill data-disabled:shadow-none max-tablet:h-11 max-tablet:rounded-[10px] max-tablet:text-15"
        >
          {isWaiting ? "Uploading…" : "Reply now"}
        </Button>
      </span>
    </>
  );

  const form = {
    onSubmit: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      void send();
    },
    ...drop,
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
      <form {...form} className="flex min-h-0 grow flex-col">
        {place === "screen" ? (
          <div className="min-h-0 grow overflow-y-auto overscroll-contain">{body}</div>
        ) : (
          <AutoHeight>{body}</AutoHeight>
        )}
        <div className="flex items-center p-1.5 max-tablet:border-t max-tablet:border-line max-tablet:py-2 max-tablet:pr-4 max-tablet:pb-[max(8px,env(safe-area-inset-bottom))]">
          {tools}
        </div>
        {dialogs}
      </form>
    );
  }
  return (
    <form {...form} className="border-y border-line max-tablet:mx-4">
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
      {dialogs}
    </form>
  );
}

/** What is being answered. A line leads from its author's photo to yours. */
function Answered({ post }: { post: PlainPost }) {
  const [part] = post.parts;
  return (
    <div inert className="relative flex gap-3 px-4 pt-1 pb-5 max-tablet:pt-2">
      <span className="absolute top-12 -bottom-1 left-[35px] w-0.5 rounded-t-full bg-ring-strong" />
      <Avatar person={post.author} size={40} />
      <div className="min-w-0 grow">
        <PostHeader post={post} />
        <div className="line-clamp-6">
          {part?.text ? (
            <PostText>{part.text}</PostText>
          ) : (
            <span className="text-15 text-ink-2">
              <MediaWords part={part} />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
