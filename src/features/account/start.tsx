import { useNavigate } from "@tanstack/react-router";

import { useMe } from "#/lib/me.ts";
import { startOver } from "#/lib/session.ts";
import { Steps } from "#/ui/steps.tsx";

import { AccountFrame } from "./frame.tsx";
import { HandleStep } from "./handle-step.tsx";
import { PeopleStep } from "./people-step.tsx";
import { ProfileStep } from "./profile-step.tsx";

/** The first one makes the profile. The others can be skipped, now or by going away. */
const STEPS = ["handle", "profile", "people"] as const;
export type StartStep = (typeof STEPS)[number];

/** The first thing after signing in for the first time. */
export function Start({ step, next }: { step: StartStep; next: string | undefined }) {
  const { setup, person } = useMe();
  const navigate = useNavigate();
  const number = STEPS.indexOf(step);

  const goTo = (to: Exclude<StartStep, "handle">, replace = false) =>
    void navigate({ to: "/start", search: { step: to, next }, replace });
  const finish = () => {
    if (next) void startOver(next);
    else void navigate({ to: "/", replace: true });
  };
  return (
    <AccountFrame
      end={
        <span>
          {number + 1} of {STEPS.length}
        </span>
      }
    >
      <Steps step={number}>
        {step === "handle" && setup && (
          <HandleStep suggestion={setup} onDone={() => goTo("profile", true)} />
        )}
        {step === "profile" && person && (
          <ProfileStep person={person} onDone={() => goTo("people")} />
        )}
        {step === "people" && <PeopleStep onDone={finish} />}
      </Steps>
    </AccountFrame>
  );
}
