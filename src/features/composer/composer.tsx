import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import {
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { Quote } from "#/features/feed/post.tsx";
import { cn } from "#/lib/cn.ts";
import { formatDayShort, formatTime } from "#/lib/dates.ts";
import { isSameDay } from "#/lib/days.ts";
import { hasAllFiles, uploadsOf } from "#/lib/drafts.ts";
import { withMod } from "#/lib/keys.ts";
import { useMe } from "#/lib/me.ts";
import { ACCEPTED } from "#/lib/media/uploads.ts";
import { quick, settle } from "#/lib/motion.ts";
import { LIMITS } from "#/shared/limits.ts";
import { useClock } from "#/state/clock.ts";
import { useCompose } from "#/state/compose.tsx";
import {
  canPost,
  dueOf,
  isEmpty,
  isEmptyPart,
  newPart,
  newPoll,
  readDraft,
  remainingIn,
  updateAttachment,
  updateDraft,
  updatePart,
  useDraft,
} from "#/state/draft.ts";
import { AutoHeight } from "#/ui/auto-height.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { IconButton } from "#/ui/button.tsx";
import { createDialog } from "#/ui/dialog-handle.ts";
import { GifIcon, PhotoIcon, PlusIcon, PollIcon } from "#/ui/icons.tsx";
import { toast } from "#/ui/toast.ts";
import { Tooltip } from "#/ui/tooltip.tsx";

import { addFiles } from "./add-files.ts";
import { ComposerPart } from "./composer-part.tsx";
import { DescribeDialog, type Describing } from "./describe-dialog.tsx";
import { DraftsButton } from "./drafts-button.tsx";
import { flyToScheduled } from "./fly.ts";
import { GifDialog } from "./gif-dialog.tsx";
import { ReplyPolicyMenu } from "./reply-policy.tsx";
import { ScheduleControl } from "./schedule-control.tsx";
import { Rail, Remaining, TagsAndWarning } from "./small.tsx";
import { TagDialog } from "./tag-dialog.tsx";
import { usePost } from "./use-post.ts";

/** Until the box in the feed has closed and settled after posting. */
const CLOSE_MS = 480;
/** The number of letters left shows from here on. */
const NEARLY_FULL = 40;

interface ComposerProps {
  /** `inline` is one line in the feed until you use it. `screen` fills a phone. */
  place: "inline" | "dialog" | "screen";
  onPosted?: () => void;
  autoFocus?: boolean;
  /** Holds still, because the draft is open somewhere else or was just posted from here. */
  paused?: boolean;
  className?: string;
}

export function Composer({
  place,
  onPosted,
  autoFocus = false,
  paused = false,
  className,
}: ComposerProps) {
  const current = useDraft();
  const [held, setHeld] = useState(current);
  if (!paused && held !== current) setHeld(current);
  const draft = paused ? held : current;

  const { person: me, features } = useMe();
  const compose = useCompose();
  const clock = useClock();
  const post = usePost();
  const isInline = place === "inline";
  const isStill = useReducedMotion();
  const [active, setActive] = useState(!isInline);
  const [activeKey, setActiveKey] = useState("");
  /** A part that was just added, or stays when the one with the keyboard goes. */
  const [focusKey, setFocusKey] = useState(autoFocus ? draft.parts.at(-1)?.key : undefined);
  const [choosingDate, setChoosingDate] = useState(false);
  const [dropping, setDropping] = useState(false);
  /** The date something was just posted for, shown until the box has closed. */
  const [sentFor, setSentFor] = useState<Date | null>(null);
  /** Post was pressed while photos were still going up. */
  const [isWaiting, setWaiting] = useState(false);
  const [describer] = useState(() => createDialog<Describing>());
  const [tagger] = useState(() => createDialog<true>());
  const [gifs] = useState(() => createDialog<true>());
  const root = useRef<HTMLDivElement>(null);
  const files = useRef<HTMLInputElement>(null);

  const { parts, quote, tagged, sensitive } = draft;
  const part = parts.find(({ key }) => key === activeKey) ?? parts.at(-1)!;
  const nothingWritten = isEmpty(draft);
  const expanded = active || !nothingWritten;
  const due = dueOf(draft, clock);
  const remaining = remainingIn(part.text);
  const hasMedia = parts.some(({ media }) => media.length > 0);
  /** Nothing but words so far. */
  const isAlone = parts.length === 1 && !quote && !hasMedia && !part.poll;
  const hasPoll = parts.some(({ poll }) => poll !== null);

  const fieldOf = (key = part.key) =>
    root.current?.querySelector<HTMLTextAreaElement>(`[data-part="${key}"] textarea`) ?? null;

  // Close back down when you leave it with nothing written.
  useEffect(() => {
    if (!isInline || !active || !nothingWritten || choosingDate) return;
    const onPointerDown = ({ target }: PointerEvent) => {
      if (target instanceof Node && !root.current?.contains(target)) setActive(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isInline, active, nothingWritten, choosingDate, root]);

  useEffect(() => {
    if (!sentFor) return;
    const timer = setTimeout(() => setSentFor(null), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [sentFor]);

  const submit = async () => {
    if (paused || isWaiting || !canPost(draft)) return;
    if (!hasAllFiles(draft)) {
      setWaiting(true);
      await uploadsOf(draft);
      setWaiting(false);
      // Whoever closed it meanwhile didn't want to post any more.
      if (!root.current || readDraft().id !== draft.id) return;
      if (!hasAllFiles(readDraft())) {
        toast("Something didn’t upload. Try it again or remove it.", undefined, "note");
        return;
      }
    }
    const date = root.current?.querySelector<HTMLElement>("[data-date]");
    if (date) flyToScheduled(date);
    setSentFor(post());
    if (isInline) {
      // Stays on the composer, so Tab and J go on from here.
      setActive(false);
      root.current?.focus({ preventScroll: true });
    }
    onPosted?.();
  };

  const add = (chosen: File[]) => {
    if (chosen.length === 0) return;
    if (part.poll) {
      toast("A part can have photos or a poll, not both", undefined, "note");
      return;
    }
    const { key, media } = part;
    void addFiles(
      chosen,
      media,
      (added) => {
        const now = readDraft().parts.find((one) => one.key === key)?.media ?? [];
        updatePart(key, { media: [...now, ...added] });
        fieldOf(key)?.focus();
      },
      (uploaded, saved) => updateAttachment(uploaded, { saved }),
    );
    if (files.current) files.current.value = "";
  };

  const addPart = () => {
    const added = newPart();
    updateDraft({ parts: parts.toSpliced(parts.indexOf(part) + 1, 0, added) });
    setFocusKey(added.key);
    setActiveKey(added.key);
  };

  const removePart = (key: string) => {
    const index = parts.findIndex((one) => one.key === key);
    const removed = parts[index];
    const next = parts[index - 1] ?? parts[index + 1];
    if (!removed || !next) return;
    updateDraft({ parts: parts.toSpliced(index, 1) });
    setActiveKey(next.key);
    const field = fieldOf(next.key);
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
    if (isEmptyPart(removed)) return;
    toast("Part removed", {
      label: "Undo",
      onClick: () => updateDraft({ parts: readDraft().parts.toSpliced(index, 0, removed) }),
    });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // The date menu sits elsewhere on the page, but its keys still arrive here.
    if (!(event.target instanceof Node) || !root.current?.contains(event.target)) return;
    if (withMod(event) && event.key === "Enter") {
      event.preventDefault();
      void submit();
    } else if (withMod(event) && event.key === ".") {
      event.preventDefault();
      setChoosingDate(true);
    } else if (event.key === "Escape" && isInline && event.target instanceof HTMLTextAreaElement) {
      if (nothingWritten) setActive(false);
      (compose.takePrevious() ?? root.current).focus({ preventScroll: true });
    }
  };

  const onPaste = (event: ClipboardEvent) => {
    const pasted = [...event.clipboardData.files];
    if (pasted.length === 0) return;
    event.preventDefault();
    add(pasted);
  };

  const drop = {
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      setDropping(true);
    },
    onDragLeave: (event: DragEvent) => {
      const { relatedTarget } = event;
      if (relatedTarget instanceof Node && root.current?.contains(relatedTarget)) return;
      setDropping(false);
    },
    onDrop: (event: DragEvent) => {
      if (event.dataTransfer.files.length === 0) return;
      event.preventDefault();
      setDropping(false);
      setActive(true);
      add([...event.dataTransfer.files]);
    },
  };

  // It takes a while to finish some drafts.
  const isLate = draft.dueAt !== null && !isSameDay(new Date(draft.dueAt), due);
  const note = (
    <p className="text-13 text-pretty text-ink-3">
      {isLate ? "The day you chose is too close now, so it goes" : "Goes"} out{" "}
      {formatDayShort(due, clock)} at {formatTime(due, clock)}.{" "}
      <ReplyPolicyMenu
        value={draft.replyPolicy}
        onChange={(replyPolicy) => updateDraft({ replyPolicy })}
      />{" "}
      You can’t edit it later, and people will see if you delete it.
    </p>
  );
  const left = remaining <= NEARLY_FULL && <Remaining value={remaining} />;

  const placeholderOf = (index: number) => {
    if (parts[index]?.poll) return "Ask something";
    if (index > 0) return "Add to it";
    return quote ? "Say something about it" : "Write something";
  };

  const body = (
    <div
      className={cn(
        "relative py-3 pr-4 pl-4",
        // In the feed it stands on the same two edges as the posts below: photo, then words.
        place !== "screen" && "pl-13",
      )}
    >
      {place !== "screen" && me && <Avatar person={me} size={24} className="absolute! left-4" />}
      <div className={cn(!expanded && "pr-46")}>
        {/* Another draft is another set of parts. They only move within one. */}
        <AnimatePresence key={draft.id} initial={false}>
          {parts.map((one, index) => (
            <m.div
              key={one.key}
              initial={{ height: 0, opacity: 0, overflowY: "clip" }}
              // A photo in someone's hand may leave its part.
              animate={{ height: "auto", opacity: 1, transitionEnd: { overflowY: "visible" } }}
              exit={{ height: 0, opacity: 0, overflowY: "clip" }}
              transition={settle}
              className="relative"
            >
              {parts.length > 1 && (
                <Rail index={index} count={parts.length} isUnderPhoto={place !== "screen"} />
              )}
              <div className={cn(index > 0 && "pt-4")}>
                <ComposerPart
                  part={one}
                  index={index}
                  count={parts.length}
                  placeholder={placeholderOf(index)}
                  room={isAlone && expanded ? (isInline ? "min-h-12" : "min-h-15") : "min-h-6"}
                  autoFocus={focusKey === one.key}
                  readOnly={isWaiting}
                  onChange={(changes) => updatePart(one.key, changes)}
                  onFocus={() => {
                    setActive(true);
                    setActiveKey(one.key);
                  }}
                  onPaste={onPaste}
                  onRemove={() => removePart(one.key)}
                  onDescribe={(key) => describer.openWithPayload({ key })}
                />
              </div>
            </m.div>
          ))}
        </AnimatePresence>
      </div>
      {quote && (
        <div inert>
          <Quote quote={quote} />
        </div>
      )}
      {hasMedia && (
        <TagsAndWarning
          tagged={tagged}
          onTag={() => tagger.openWithPayload(true)}
          sensitive={sensitive}
          onSensitive={() => updateDraft({ sensitive: !sensitive })}
        />
      )}
      {place !== "screen" && (
        <AnimatePresence initial={false}>
          {expanded && (
            <m.div
              className="pt-3"
              initial={{ opacity: 0 }}
              // Waits for the box to open, so it never shows on top of the tools.
              animate={{ opacity: 1, transition: { duration: 0.16, delay: 0.14 } }}
              exit={{ opacity: 0, transition: { duration: 0 } }}
            >
              {note}
            </m.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );

  const canAddPart = !isEmptyPart(part) && parts.length < LIMITS.partsPerPost;
  const canAddMedia =
    !part.poll &&
    part.media.length < LIMITS.mediaPerPart &&
    part.media.every(({ shown }) => shown.kind === "image");
  const tools = (
    <>
      <input
        ref={files}
        type="file"
        accept={ACCEPTED}
        multiple
        hidden
        onChange={(event) => add([...(event.target.files ?? [])])}
      />
      <AnimatePresence initial={false}>
        {expanded && (
          <m.div
            className="flex shrink-0 max-[359px]:*:-mr-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={quick}
          >
            <Tooltip label="Photo or video">
              <IconButton
                label="Add a photo or video"
                disabled={!canAddMedia || isWaiting}
                onClick={() => files.current?.click()}
              >
                <PhotoIcon />
              </IconButton>
            </Tooltip>
            {features.klipyKey && (
              <Tooltip label="GIF">
                <IconButton
                  label="Add a GIF"
                  disabled={part.media.length > 0 || part.poll !== null || isWaiting}
                  onClick={() => gifs.openWithPayload(true)}
                  // The narrowest phones have no room for a fourth one.
                  className="max-[359px]:hidden"
                >
                  <GifIcon />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip label="Poll">
              <IconButton
                label={part.poll ? "Remove the poll" : "Add a poll"}
                aria-pressed={part.poll !== null}
                disabled={part.media.length > 0 || (hasPoll && !part.poll) || isWaiting}
                onClick={() => {
                  updatePart(part.key, { poll: part.poll ? null : newPoll() });
                  fieldOf()?.focus();
                }}
                className="aria-pressed:bg-fill aria-pressed:text-ink"
              >
                <PollIcon />
              </IconButton>
            </Tooltip>
            <Tooltip label="Another part">
              <IconButton
                label="Add another part"
                disabled={!canAddPart || isWaiting}
                onClick={addPart}
              >
                <PlusIcon />
              </IconButton>
            </Tooltip>
          </m.div>
        )}
      </AnimatePresence>
      <div className="ml-auto flex min-w-0 items-center gap-3">
        {place !== "screen" && left}
        {/* The dialog has it at the top. */}
        {isInline && active && nothingWritten && <DraftsButton />}
        <ScheduleControl
          value={sentFor ?? due}
          onChange={(date) =>
            updateDraft({
              dueAt: date.toISOString(),
              isTimed: formatTime(date, clock) !== formatTime(clock.now, clock),
            })
          }
          open={choosingDate}
          onOpenChange={setChoosingDate}
          canPost={canPost(draft)}
          isWaiting={isWaiting}
          onPost={() => void submit()}
          resting={!expanded}
          returnTo={() => fieldOf()}
        />
      </div>
    </>
  );

  const frame = {
    ref: root,
    "data-composer": place,
    tabIndex: -1,
    onKeyDown,
    // Anywhere in the box that isn't a button puts you in the text.
    onClick: ({ target, currentTarget }: MouseEvent) => {
      if (!(target instanceof Element) || !currentTarget.contains(target)) return;
      if (!target.closest("button, input, textarea, li")) fieldOf()?.focus();
    },
    ...drop,
  };

  const dialogs = (
    <>
      <DescribeDialog
        handle={describer}
        media={parts.flatMap(({ media }) => media)}
        onDescribe={(key, alt) => updateAttachment(key, { alt })}
      />
      <GifDialog handle={gifs} onPick={(gif) => updatePart(part.key, { media: [gif] })} />
      <TagDialog
        handle={tagger}
        tagged={tagged}
        onChange={(next) => updateDraft({ tagged: next })}
      />
    </>
  );

  if (place === "screen") {
    return (
      <div {...frame} className={cn("flex min-h-0 grow flex-col outline-none", className)}>
        <div className="min-h-0 grow overflow-y-auto overscroll-contain">{body}</div>
        {/* Says when it goes out right above the button that sends it. */}
        <div className="flex items-end justify-between gap-4 px-4 pt-2 pb-3">
          {note}
          {left}
        </div>
        <div className="flex items-center gap-2 border-t border-line py-2 pr-4 pb-[max(8px,env(safe-area-inset-bottom))] pl-[5.5px]">
          {tools}
        </div>
        {dialogs}
      </div>
    );
  }
  return (
    <div {...frame} className={cn("relative outline-none", className)}>
      <AutoHeight>{body}</AutoHeight>
      {/* At rest it lies over the one line there is, so only its controls may catch the pointer. */}
      <m.div
        className="pointer-events-none relative flex h-12 items-center px-1.5 *:pointer-events-auto"
        initial={false}
        animate={{ marginTop: expanded ? 0 : -48 }}
        transition={isStill ? { duration: 0 } : settle}
      >
        {tools}
      </m.div>
      <AnimatePresence>
        {dropping && (
          <m.div
            className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-[inherit] bg-floating/92 text-14 font-medium shadow-[inset_0_0_0_1.5px_var(--field-focus)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={quick}
          >
            <PhotoIcon className="text-ink-2" />
            Drop to add
          </m.div>
        )}
      </AnimatePresence>
      {dialogs}
    </div>
  );
}
