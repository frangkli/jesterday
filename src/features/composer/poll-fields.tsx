import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";

import { settle } from "#/lib/motion.ts";
import { LIMITS } from "#/shared/limits.ts";
import { type DraftPoll, newAnswer } from "#/state/draft.ts";
import { ChevronDownIcon, PlusIcon, SmallCloseIcon } from "#/ui/icons.tsx";
import { Menu, MenuChoice } from "#/ui/menu.tsx";

const HOUR = 60;
const DAY = 24 * HOUR;
const LENGTHS = [
  { value: String(HOUR), label: "1 hour" },
  { value: String(6 * HOUR), label: "6 hours" },
  { value: String(DAY), label: "1 day" },
  { value: String(3 * DAY), label: "3 days" },
  { value: String(7 * DAY), label: "7 days" },
];

interface PollFieldsProps {
  poll: DraftPoll;
  onChange: (poll: DraftPoll) => void;
}

/** Two to four answers, and how long people can choose one. */
export function PollFields({ poll, onChange }: PollFieldsProps) {
  const { answers, minutes } = poll;
  const list = useRef<HTMLDivElement>(null);
  const change = (next: DraftPoll["answers"]) => onChange({ ...poll, answers: next });

  const remove = (index: number) => {
    const rest = answers.filter((_, at) => at !== index);
    // The keyboard goes to the answer that takes its place, or to the last one.
    const next = rest[Math.min(index, rest.length - 1)];
    list.current?.querySelector<HTMLElement>(`[data-answer="${next?.key}"]`)?.focus();
    change(rest);
  };

  return (
    <div ref={list} className="mt-3 -mb-1.5 flex flex-col">
      <AnimatePresence initial={false}>
        {answers.map(({ key, text }, index) => (
          <m.div
            key={key}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={settle}
            className="overflow-y-clip"
          >
            <div className="relative pb-1.5">
              <input
                data-answer={key}
                value={text}
                dir="auto"
                maxLength={LIMITS.pollOptionLength}
                placeholder={`Answer ${index + 1}`}
                aria-label={`Answer ${index + 1}`}
                autoFocus={index > 1}
                onChange={(event) =>
                  change(
                    answers.map((other) =>
                      other.key === key ? { key, text: event.target.value } : other,
                    ),
                  )
                }
                className="field h-9 w-full pr-10 pl-3 text-14 max-tablet:h-11 max-tablet:text-16"
              />
              {answers.length > 2 && (
                <button
                  type="button"
                  aria-label={`Remove answer ${index + 1}`}
                  onClick={() => remove(index)}
                  className="press hit absolute! top-1.5 right-1.5 flex size-6 items-center justify-center rounded-md text-ink-3 hover:bg-fill hover:text-ink max-tablet:top-2.5"
                >
                  <SmallCloseIcon />
                </button>
              )}
            </div>
          </m.div>
        ))}
      </AnimatePresence>
      <div className="flex items-center justify-between">
        {answers.length < LIMITS.pollOptions && (
          <button
            type="button"
            onClick={() => change([...answers, newAnswer()])}
            className="press flex h-9 items-center gap-1.5 rounded-lg pr-3 pl-2 text-14 text-ink-2 hover:bg-fill hover:text-ink max-tablet:h-11"
          >
            <PlusIcon className="size-4.5" />
            Add an answer
          </button>
        )}
        <Menu
          align="end"
          className="min-w-40"
          trigger={
            <button
              type="button"
              className="press ml-auto flex h-9 items-center gap-0.5 rounded-lg pr-1.5 pl-2.5 text-14 text-ink-2 hover:bg-fill hover:text-ink data-popup-open:bg-fill data-popup-open:text-ink max-tablet:h-11"
            >
              Open for {LENGTHS.find(({ value }) => Number(value) === minutes)?.label}
              <ChevronDownIcon className="text-ink-3" />
            </button>
          }
        >
          <MenuChoice
            closeOnClick
            value={String(minutes)}
            onChange={(value) => onChange({ ...poll, minutes: Number(value) })}
            options={LENGTHS}
          />
        </Menu>
      </div>
    </div>
  );
}
