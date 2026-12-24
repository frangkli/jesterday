import { type Clock, formatAge, formatDay } from "#/lib/dates.ts";
import { useClock } from "#/state/clock.ts";

interface TimeProps {
  /** As it comes from the server. */
  at: string;
  className?: string;
}

/** Each of these is as small as it can be, because it is written again as time goes by. */

/** "4m" */
export const Age = ({ at, className }: TimeProps) => (
  <time dateTime={at} className={className}>
    {formatAge(new Date(at), useClock())}
  </time>
);

/** "Jan 23", or any other way to write it. */
export const Day = ({
  at,
  format = formatDay,
  className,
}: TimeProps & { format?: (date: Date, clock: Clock) => string }) => (
  <time dateTime={at} className={className}>
    {format(new Date(at), useClock())}
  </time>
);
