import { useState, type KeyboardEvent } from "react";

import { useClock } from "#/lib/clock.ts";
import { formatTime } from "#/lib/dates.ts";
import { withTime } from "#/lib/days.ts";
import { couldBeTime, parseTime } from "#/lib/parse-date.ts";

interface TimeFieldProps {
  value: Date;
  /** What is being typed, or null when nobody is typing. */
  text: string | null;
  onText: (text: string | null) => void;
  onChange: (value: Date) => void;
  onDone: () => void;
  /** The time is one, but not one that can be used on this day. */
  outOfRange: boolean;
}

const QUARTER = 15 * 60_000;

/** Takes "9", "9pm", "21:30". The arrow keys move it by a quarter of an hour. */
export function TimeField({ value, text, onText, onChange, onDone, outOfRange }: TimeFieldProps) {
  const clock = useClock();
  const [typing, setTyping] = useState(false);
  const isWrong = text !== null && !(typing ? couldBeTime(text) : parseTime(text));

  // Text we can't use stays where it is, marked, instead of turning back into the old time.
  const onBlur = () => {
    setTyping(false);
    const time = text === null ? null : parseTime(text);
    if (time && !outOfRange) onChange(withTime(value, time));
    if ((time && !outOfRange) || !text?.trim()) onText(null);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      onDone();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      const steps = value.getTime() / QUARTER;
      const next = event.key === "ArrowUp" ? Math.floor(steps) + 1 : Math.ceil(steps) - 1;
      onChange(withTime(value, new Date(next * QUARTER)));
      onText(null);
    }
  };

  return (
    <input
      value={text ?? formatTime(value, clock)}
      onChange={(event) => onText(event.target.value)}
      onFocus={(event) => {
        setTyping(true);
        event.target.select();
      }}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      aria-label="Time it goes out"
      aria-invalid={isWrong || outOfRange}
      autoComplete="off"
      className="field h-8 w-[5.25rem] px-2.5 text-14 text-ink tabular-nums max-tablet:w-[6.75rem] touch:h-11 touch:text-16"
    />
  );
}
