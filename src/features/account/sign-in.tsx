import { useKeptWords } from "#/features/home/kept-words.ts";
import { formatDay, monthFromNow } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { useClock } from "#/state/clock.ts";

import { AccountFrame, StepTitle } from "./frame.tsx";
import { RealAccounts } from "./real-accounts.tsx";
import { SamplePeople } from "./sample-people.tsx";

export function SignIn({ next, isBackFromX }: { next: string; isBackFromX: boolean }) {
  const { features } = useMe();
  const words = useKeptWords();
  const title = words ? "Sign in to post it" : "Sign in";
  return (
    <AccountFrame>
      {words && <KeptLine words={words} />}
      {features.signIn ? (
        <RealAccounts title={title} next={next} isBackFromX={isBackFromX} />
      ) : (
        <StepTitle title={title}>
          {!features.local && "It isn’t possible yet, because this server has no keys for it."}
        </StepTitle>
      )}
      {features.local && (
        <div className={features.signIn ? "mt-10 border-t border-line pt-6" : undefined}>
          <SamplePeople next={next} />
        </div>
      )}
    </AccountFrame>
  );
}

/** What they wrote on the welcome page, still there and still for the same day. */
function KeptLine({ words }: { words: string }) {
  const clock = useClock();
  return (
    <p className="mb-8 flex items-baseline justify-between gap-6 border-y border-line py-4 text-16">
      <span
        dir="auto"
        className="line-clamp-4 min-w-0 text-pretty wrap-anywhere"
        style={{ viewTransitionName: "line" }}
      >
        {words}
      </span>
      <span className="shrink-0 text-14 text-ink-3">{formatDay(monthFromNow(clock), clock)}</span>
    </p>
  );
}
