import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import {
  type ClipboardEvent,
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import { Quote } from "#/features/feed/post.tsx";
import { useClock } from "#/lib/clock.ts";
import { cn } from "#/lib/cn.ts";
import { formatDayShort, formatTime } from "#/lib/dates.ts";
import { isSameDay } from "#/lib/days.ts";
import { focusAtEnd } from "#/lib/focus-at-end.ts";
import { withMod } from "#/lib/keys.ts";
import { useMe } from "#/lib/me.ts";
import { quick, settle } from "#/lib/motion.ts";
import { toast } from "#/lib/toast.ts";
import { LIMITS } from "#/shared/limits.ts";
import { isBlank } from "#/shared/text.ts";
import { hasAllFiles, uploadsOf } from "#/state/account-drafts.ts";
import { useCompose } from "#/state/compose.tsx";
import {
  canPost,
  type DraftPart,
  dueOf,
  isEmptyDraft,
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
import { PlusIcon, PollIcon } from "#/ui/icons.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

import { AddButtons } from "./add-buttons.tsx";
import { addFiles } from "./add-files.ts";
import { ComposerPart } from "./composer-part.tsx";
import { DescribeDialog, type Describing } from "./describe-dialog.tsx";
import { DraftsButton } from "./drafts-button.tsx";
import { DropHint } from "./drop-hint.tsx";
import { flyToScheduled } from "./fly.ts";
import { GifDialog } from "./gif-dialog.tsx";
import { ReplyPolicyMenu } from "./reply-policy.tsx";
import { ScheduleControl } from "./schedule-control.tsx";
import { AttachedCard, Rail, Remaining, TagsAndWarning } from "./small.tsx";
import { TagDialog } from "./tag-dialog.tsx";
import { Unfold } from "./unfold.tsx";
import { useFiles } from "./use-files.ts";
import { usePost } from "./use-post.ts";
import { useQuote } from "./use-quote.ts";

/** Until the box in the feed has closed and settled after posting. */
const CLOSE_MS = 480;
/** Of what is being written, in rem. */
const LINE = 1.5;

/** Below a long text, a part that is just opening would stay under the edge of the screen. */
function keepInSight(field: HTMLElement | null) {
  if (field === document.activeElement) field?.scrollIntoView({ block: "nearest" });
}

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

  const { person: me } = useMe();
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
  /** The date something was just posted for, shown until the box has closed. */
  const [sentFor, setSentFor] = useState<Date | null>(null);
  /** Post was pressed while photos were still going up. */
  const [isWaiting, setWaiting] = useState(false);
  const [describer] = useState(() => createDialog<Describing>());
  const [tagger] = useState(() => createDialog<true>());
  const [gifs] = useState(() => createDialog<true>());
  const root = useRef<HTMLDivElement>(null);
  /** Parts that were taken out and may come back, each with its place at that moment. */
  const taken = useRef<{ part: DraftPart; index: number }[]>([]);

  const { parts, quote, tagged, sensitive } = draft;
  const part = parts.find(({ key }) => key === activeKey) ?? parts.at(-1)!;
  const nothingWritten = isEmptyDraft(draft);
  const expanded = active || !nothingWritten;
  const due = dueOf(draft, clock);
  const remaining = remainingIn(part.text);
  const hasMedia = parts.some(({ media }) => media.length > 0);
  const hasPoll = parts.some(({ poll }) => poll !== null);
  const isOnlyWords = parts.length === 1 && !quote && !hasMedia && !hasPoll;
  const room = expanded && isOnlyWords ? (isInline ? 2 : 2.5) * LINE : LINE;

  const fieldOf = (key?: string) =>
    root.current?.querySelector<HTMLTextAreaElement>(`[data-part="${key ?? part.key}"] textarea`) ??
    null;

  // Close back down when you leave it with nothing written.
  useEffect(() => {
    if (!isInline || !active || !nothingWritten || choosingDate) return;
    const onPointerDown = ({ target }: PointerEvent) => {
      if (!(target instanceof Element) || root.current?.contains(target)) return;
      // A menu or a dialog of its own is elsewhere on the page.
      if (!target.closest("[data-base-ui-portal]")) setActive(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isInline, active, nothingWritten, choosingDate, root]);

  useEffect(() => {
    if (!sentFor) return;
    const timer = setTimeout(() => setSentFor(null), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [sentFor]);

  const answerOf = (key: string | undefined) =>
    root.current?.querySelector<HTMLElement>(`[data-answer="${key}"]`);

  /** Post can't be pressed then, but the keys for it can. */
  const askForPoll = ({ key, text, poll }: DraftPart) => {
    if (!poll) return;
    const empty = poll.answers.filter((answer) => isBlank(answer.text));
    if (isBlank(text)) {
      toast("A poll needs a question", undefined, "note");
      fieldOf(key)?.focus();
    } else if (poll.answers.length - empty.length < 2) {
      toast("A poll needs two answers", undefined, "note");
      answerOf(empty[0]?.key)?.focus();
    }
  };

  const submit = async () => {
    if (paused || isWaiting) return;
    if (!canPost(draft)) {
      for (const one of parts) askForPoll(one);
      return;
    }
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
    if (date) flyToScheduled(date, formatDayShort(due, clock));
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
    const { key } = part;
    void addFiles(chosen, {
      read: () => readDraft().parts.find((one) => one.key === key)?.media ?? [],
      set: (media) => {
        updatePart(key, { media });
        fieldOf(key)?.focus();
      },
      onChange: updateAttachment,
    });
  };

  const { isOver, handlers } = useFiles((dropped) => {
    setActive(true);
    add(dropped);
  });

  const quoting = useQuote(part);
  const removeQuote = () => {
    quoting.remove();
    fieldOf()?.focus();
  };

  const addPart = () => {
    const added = newPart();
    updateDraft({ parts: parts.toSpliced(parts.indexOf(part) + 1, 0, added) });
    setFocusKey(added.key);
    setActiveKey(added.key);
  };

  const bringBackPart = (one: (typeof taken.current)[number]) => {
    // The places of those that went after it were counted without it.
    const [, ...later] = taken.current.splice(taken.current.indexOf(one));
    for (const other of later)
      if (other.index < one.index) one.index -= 1;
      else other.index += 1;
    taken.current.push(...later);
    const now = readDraft();
    // Alone when the others were posted meanwhile.
    updateDraft({
      parts: isEmptyDraft(now) ? [one.part] : now.parts.toSpliced(one.index, 0, one.part),
    });
  };

  const removePart = (key: string) => {
    const index = parts.findIndex((one) => one.key === key);
    const removed = parts[index];
    const next = parts[index - 1] ?? parts[index + 1];
    if (!removed || !next) return;
    updateDraft({ parts: parts.toSpliced(index, 1) });
    setActiveKey(next.key);
    focusAtEnd(fieldOf(next.key));
    if (isEmptyPart(removed)) return;
    const one = { part: removed, index };
    taken.current.push(one);
    toast("Part removed", { label: "Undo", onClick: () => bringBackPart(one) });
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
  const left = <Remaining value={remaining} />;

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
      {/* With another draft everything is another. Things only move within one. */}
      <Fragment key={draft.id}>
        <div className={cn(!expanded && "pr-46")}>
          <AnimatePresence initial={false}>
            {parts.map((one, index) => (
              <Unfold
                key={one.key}
                onUpdate={() => keepInSight(fieldOf(one.key))}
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
                    room={room}
                    autoFocus={focusKey === one.key}
                    readOnly={isWaiting}
                    onChange={(changes) => updatePart(one.key, changes)}
                    onFocus={() => {
                      setActive(true);
                      setActiveKey(one.key);
                    }}
                    onRemove={() => removePart(one.key)}
                    onDescribe={(key) => describer.openWithPayload({ key })}
                  />
                </div>
              </Unfold>
            ))}
          </AnimatePresence>
        </div>
        <AnimatePresence initial={false}>
          {quote && (
            <AttachedCard label="Remove the quote" onRemove={removeQuote}>
              <div inert>
                <Quote quote={quote} />
              </div>
            </AttachedCard>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {hasMedia && (
            <Unfold>
              <TagsAndWarning
                tagged={tagged}
                onTag={() => tagger.openWithPayload(true)}
                sensitive={sensitive}
                onSensitive={() => updateDraft({ sensitive: !sensitive })}
              />
            </Unfold>
          )}
        </AnimatePresence>
      </Fragment>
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
  const tools = (
    <>
      <AnimatePresence initial={false}>
        {expanded && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={quick}
          >
            <AddButtons
              media={part.media}
              disabled={part.poll !== null || isWaiting}
              onFiles={add}
              onGif={() => gifs.openWithPayload(true)}
            >
              <Tooltip label="Poll">
                <IconButton
                  label={part.poll ? "Remove the poll" : "Add a poll"}
                  aria-pressed={part.poll !== null}
                  disabled={part.media.length > 0 || (hasPoll && !part.poll) || isWaiting}
                  onClick={() => {
                    const poll = part.poll ? null : newPoll();
                    // At once, so the keyboard can go on to the answers.
                    flushSync(() => updatePart(part.key, { poll }));
                    if (poll && !isBlank(part.text)) answerOf(poll.answers[0]?.key)?.focus();
                    else fieldOf()?.focus();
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
            </AddButtons>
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
    // Anywhere in the box that isn't a button puts you at the end of the text.
    onClick: ({ target, currentTarget }: MouseEvent) => {
      if (!(target instanceof Element) || !currentTarget.contains(target)) return;
      if (!target.closest("button, input, textarea, li")) focusAtEnd(fieldOf());
    },
    ...handlers,
    onPaste: (event: ClipboardEvent) => {
      handlers.onPaste(event);
      void quoting.onPaste(event);
    },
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
      <div {...frame} className={cn("relative flex min-h-0 grow flex-col outline-none", className)}>
        <div className="min-h-0 grow overflow-y-auto overscroll-contain">{body}</div>
        {/* Says when it goes out right above the button that sends it. */}
        <div className="flex items-end justify-between gap-4 px-4 pt-2 pb-3">
          {note}
          {left}
        </div>
        <div className="flex items-center gap-x-2 border-t border-line py-2 pr-4 pb-[max(--spacing(2),var(--safe-bottom))] pl-[5.5px] max-narrow:flex-wrap">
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
      <DropHint show={isOver} />
      {dialogs}
    </div>
  );
}
