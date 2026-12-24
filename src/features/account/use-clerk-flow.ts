import { useClerk, useSignIn, useSignUp } from "@clerk/tanstack-react-start";
import { useEffect, useEffectEvent, useState } from "react";

import { startOver } from "#/lib/session.ts";

import { explainClerk, isAlreadyIn, isNewPerson } from "./clerk-errors.ts";

/** What someone was doing when something went wrong. */
export type Action = "x" | "email" | "code" | "resend";
export interface Problem {
  action: Action;
  words: string;
}

type Outcome = Promise<{ error: Error | null }>;
type SignIn = ReturnType<typeof useSignIn>["signIn"];
type SignUp = ReturnType<typeof useSignUp>["signUp"];

const UNFINISHED = new Error("Clerk wants something that this page doesn’t ask for");

/**
 * Signing in with Clerk, on a page of our own. There is no separate way to sign up: someone new gets
 * an account at the end. Where someone is on the way is kept by Clerk, so it survives a reload.
 */
export function useClerkFlow(next: string) {
  const clerk = useClerk();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const [busy, setBusy] = useState<Action>();
  const [problem, setProblem] = useState<Problem>();
  const [openedAt] = useState(() => Date.now());

  /** They came from X, which didn't tell us their email address, and the account needs one. */
  const isWithoutEmail =
    Boolean(signUp.id) &&
    signUp.status === "missing_requirements" &&
    signUp.verifications.externalAccount.status === "verified";
  const code = isWithoutEmail ? signUp.verifications.emailAddress : signIn.firstFactorVerification;
  const awaitsCode =
    // Once the code was right, the step stays until the next page is there.
    busy === "code" ||
    (code.strategy === "email_code" &&
      code.status !== "verified" &&
      // Not one from another day.
      (code.expireAt?.getTime() ?? 0) > openedAt);

  const run = async (action: Action, attempt: () => Outcome) => {
    setBusy(action);
    setProblem(undefined);
    const { error } = await attempt();
    if (isAlreadyIn(error)) return startOver(next);
    if (error) {
      setProblem({
        action,
        words:
          error === UNFINISHED
            ? "Your account needs something this page can’t ask for. Try another way to sign in."
            : explainClerk(error),
      });
    }
    // Otherwise the page is about to change. Letting go of the button first would flicker.
    if (error || action === "email" || action === "resend") setBusy(undefined);
  };

  const finish = async (attempt: SignIn | SignUp): Outcome => {
    if (attempt.status !== "complete") return { error: UNFINISHED };
    return attempt.finalize({
      // Safari only keeps the session for long when it passes by an address of Clerk's.
      navigate: ({ decorateUrl }) => startOver(decorateUrl(next)),
    });
  };

  const letGo = useEffectEvent(() => setBusy(undefined));
  useEffect(() => {
    // Back from X with the browser's own button: the page is as it was left.
    const onShow = (event: PageTransitionEvent) => event.persisted && letGo();
    addEventListener("pageshow", onShow);
    return () => removeEventListener("pageshow", onShow);
  }, []);

  return {
    step: awaitsCode ? "code" : isWithoutEmail ? "address" : "start",
    email: (isWithoutEmail ? signUp.emailAddress : signIn.identifier) ?? "",
    busy,
    problem,
    setProblem,
    /** Clerk's code didn't arrive, for example because something blocks it. */
    isBroken: clerk.status === "error",

    continueWithX: () =>
      run("x", async () => {
        const back = `${location.origin}/sign-in?${new URLSearchParams({ from: "x", next })}`;
        // Not `signIn.sso`, which goes on with an attempt that X refused before, and gets nowhere.
        const { error } = await signIn.create({
          strategy: "oauth_x",
          redirectUrl: back,
          actionCompleteRedirectUrl: back,
        });
        const address = signIn.firstFactorVerification.externalVerificationRedirectURL;
        if (error || !address) return { error: error ?? UNFINISHED };
        location.assign(address);
        return { error };
      }),
    sendCode: (email: string) =>
      run("email", async () => {
        if (isWithoutEmail) {
          const { error } = await signUp.update({ emailAddress: email });
          return error ? { error } : signUp.verifications.sendEmailCode();
        }
        const { error } = await signIn.create({ identifier: email, signUpIfMissing: true });
        return error ? { error } : signIn.emailCode.sendCode();
      }),
    sendAgain: () =>
      run("resend", () =>
        isWithoutEmail ? signUp.verifications.sendEmailCode() : signIn.emailCode.sendCode(),
      ),
    checkCode: (typed: string) =>
      run("code", async () => {
        if (isWithoutEmail) {
          const { error } = await signUp.verifications.verifyEmailCode({ code: typed });
          return error ? { error } : finish(signUp);
        }
        const { error } = await signIn.emailCode.verifyCode({ code: typed });
        if (!isNewPerson(error)) return error ? { error } : finish(signIn);
        const { error: refused } = await signUp.create({ transfer: true });
        return refused ? { error: refused } : finish(signUp);
      }),
    /** Back to the first step, to use another address or another way. */
    startAgain: async () => {
      setProblem(undefined);
      await Promise.all([signIn.reset(), signUp.reset()]);
    },
  } as const;
}

export type ClerkFlow = ReturnType<typeof useClerkFlow>;
