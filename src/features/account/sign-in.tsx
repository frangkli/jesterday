import { useKeptWords } from "#/features/home/kept-words.ts";
import { useMe } from "#/lib/me.ts";
import { SitePages } from "#/ui/site-pages.tsx";

import { AccountFrame, StepTitle } from "./frame.tsx";
import { RealAccounts } from "./real-accounts.tsx";
import { SamplePeople } from "./sample-people.tsx";

export function SignIn({ next, isBackFromX }: { next: string; isBackFromX: boolean }) {
  const { features } = useMe();
  const words = useKeptWords();
  const title = words ? "Sign in to post it" : "Sign in";
  return (
    <AccountFrame>
      {features.signIn ? (
        <RealAccounts title={title} next={next} isBackFromX={isBackFromX} />
      ) : (
        <StepTitle title={title} />
      )}
      {features.local && (
        <div className={features.signIn ? "mt-10 border-t border-line pt-6" : undefined}>
          <SamplePeople next={next} />
        </div>
      )}
      <p className="mt-10 flex gap-5 text-13 text-ink-3 empty:hidden">
        <SitePages className="hit rounded-[3px] hover-fade hover:text-ink" />
      </p>
    </AccountFrame>
  );
}
