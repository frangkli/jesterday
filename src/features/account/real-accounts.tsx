import { HandleSSOCallback, useClerk, useSignIn } from "@clerk/tanstack-react-start";
import { useNavigate } from "@tanstack/react-router";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";

import { cn } from "#/lib/cn.ts";
import { useMe } from "#/lib/me.ts";
import { startOver } from "#/lib/session.ts";
import { useTypedEarly } from "#/lib/typed-early.ts";
import { Button, TextButton } from "#/ui/button.tsx";
import { Steps } from "#/ui/steps.tsx";

import { explainApiError } from "./clerk-errors.ts";
import { Clerk } from "./clerk.tsx";
import { CodeField } from "./code-field.tsx";
import { StepTitle } from "./frame.tsx";
import { type Action, type ClerkFlow, useClerkFlow } from "./use-clerk-flow.ts";

interface RealAccountsProps {
  title: string;
  next: string;
  /** Someone who went to X and is back. */
  isBackFromX: boolean;
}

/** Signing in with a code by email, or with X. The first time it also makes the account. */
export const RealAccounts = (props: RealAccountsProps) => (
  <Clerk hasDialogs>
    <Ways {...props} />
  </Clerk>
);

function Ways({ title, next, isBackFromX }: RealAccountsProps) {
  const flow = useClerkFlow(next);
  const navigate = useNavigate();
  if (isBackFromX)
    return (
      <BackFromX
        next={next}
        onReturn={(words) => {
          if (words) flow.setProblem({ action: "x", words });
          void navigate({ to: "/sign-in", search: { next }, replace: true });
        }}
      />
    );
  const isCode = flow.step === "code";
  return (
    <>
      <Steps step={isCode ? 1 : 0}>
        {isCode ? <CodeStep flow={flow} /> : <FirstStep flow={flow} title={title} />}
      </Steps>
      {/* Clerk draws its check for robots in here, when it wants one. */}
      <div id="clerk-captcha" data-cl-size="flexible" className="mt-4 empty:hidden" />
    </>
  );
}

function FirstStep({ flow, title }: { flow: ClerkFlow; title: string }) {
  const { step, busy, problem, isBroken, continueWithX, sendCode } = flow;
  const { signInWithX } = useMe().features;
  const [email, setEmail] = useState(flow.email);
  const field = useRef<HTMLInputElement>(null);
  useTypedEarly(field, setEmail);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void sendCode(email.trim());
  };
  if (isBroken) return <Broken title={title} />;
  const isAddress = step === "address";
  return (
    <>
      {isAddress ? (
        <StepTitle title="Your email address">
          X didn’t tell us. We only use it to let you in, and when something is wrong with your
          account.
        </StepTitle>
      ) : (
        <>
          <StepTitle title={title} />
          {signInWithX && (
            <>
              <Button
                variant="solid"
                size={44}
                disabled={busy !== undefined}
                onClick={() => void continueWithX()}
                className="w-full"
              >
                <XLogo />
                {busy === "x" ? "Opening X…" : "Continue with X"}
              </Button>
              {problem?.action === "x" && <Note flow={flow} about={["x"]} />}
              <p className="my-5 flex items-center gap-3 text-13 text-ink-3 before:h-px before:grow before:bg-line after:h-px after:grow after:bg-line">
                or
              </p>
            </>
          )}
        </>
      )}
      <form onSubmit={submit} className="flex flex-col gap-2.5">
        <input
          ref={field}
          type="email"
          value={email}
          required
          autoFocus={isAddress}
          autoComplete="email"
          placeholder="you@example.com"
          aria-label="Email address"
          aria-invalid={problem?.action === "email" || undefined}
          onChange={(event) => setEmail(event.target.value)}
          className="field h-11 px-3.5 text-15 text-ink touch:text-16"
        />
        <Button
          variant={signInWithX ? "outline" : "solid"}
          type="submit"
          size={44}
          disabled={busy !== undefined}
        >
          {busy === "email" ? "Sending a code…" : "Continue with email"}
        </Button>
      </form>
      <Note flow={flow} about={["email"]}>
        New here? This is how you get an account, too.
      </Note>
    </>
  );
}

function CodeStep({ flow }: { flow: ClerkFlow }) {
  const { email, busy, problem, checkCode, sendAgain, startAgain } = flow;
  const note = useId();
  const [isSentAgain, setSentAgain] = useState(false);
  let words = "";
  if (busy === "code") words = "Checking…";
  else if (isSentAgain && busy !== "resend") words = "A new code is on its way.";
  return (
    <>
      <StepTitle title="Check your email">
        We sent a code to <span className="font-medium wrap-anywhere text-ink">{email}</span>. It
        works for ten minutes.
      </StepTitle>
      <CodeField
        onComplete={(code) => {
          setSentAgain(false);
          void checkCode(code);
        }}
        isWrong={problem?.action === "code"}
        isBusy={busy === "code"}
        describedBy={note}
      />
      <Note id={note} flow={flow} about={["code", "resend"]}>
        {words}
      </Note>
      <p className="mt-4 flex flex-wrap justify-between gap-x-4 gap-y-3 text-14">
        <SendAgain
          onPress={() => {
            setSentAgain(true);
            void sendAgain();
          }}
        />
        <TextButton onClick={() => void startAgain()}>Use another address</TextButton>
      </p>
    </>
  );
}

/** Clerk refuses a second code within half a minute, and the first one is often just slow. */
const PAUSE_S = 30;

function SendAgain({ onPress }: { onPress: () => void }) {
  const [left, setLeft] = useState(PAUSE_S);
  useEffect(() => {
    if (left === 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  if (left > 0) return <span className="text-ink-3 tabular-nums">Send a new code in {left} s</span>;
  return (
    <TextButton
      onClick={() => {
        onPress();
        setLeft(PAUSE_S);
      }}
    >
      Send a new code
    </TextButton>
  );
}

interface NoteProps {
  id?: string;
  flow: ClerkFlow;
  about: Action[];
  children?: ReactNode;
}

/** What went wrong, right below the thing it is about. Its line is always there, so nothing jumps. */
function Note({ id, flow: { problem }, about, children }: NoteProps) {
  const words = problem && about.includes(problem.action) ? problem.words : undefined;
  return (
    <p
      id={id}
      role="alert"
      className={cn("mt-2.5 min-h-5 text-14", words ? "text-liked" : "text-ink-3")}
    >
      {words ?? children}
    </p>
  );
}

const Broken = ({ title }: { title: string }) => (
  <>
    <StepTitle title={title}>
      The part of this page that signs you in didn’t load. An ad blocker can be the reason, or your
      connection.
    </StepTitle>
    <Button size={44} className="w-full" onClick={() => location.reload()}>
      Try again
    </Button>
  </>
);

/** Enough for a slow connection. After that something is wrong. */
const PATIENCE_MS = 15_000;

/** Finishes what was started on X, or says why it can't. */
function BackFromX({ next, onReturn }: { next: string; onReturn: (words?: string) => void }) {
  const { loaded, status } = useClerk();
  const { signIn } = useSignIn();
  const { error } = signIn.firstFactorVerification;
  const giveUp = useEffectEvent(onReturn);
  useEffect(() => {
    if (error) giveUp(explainApiError(error));
    else if (status === "error") giveUp();
    const timer = setTimeout(giveUp, PATIENCE_MS, "That took too long. Try again.");
    return () => clearTimeout(timer);
  }, [error, status]);
  return (
    <>
      <StepTitle title="Signing you in…" />
      {loaded && !error && (
        <HandleSSOCallback
          navigateToApp={({ decorateUrl }) => void startOver(decorateUrl(next))}
          // Something is still missing. The first step sees what.
          navigateToSignIn={() => onReturn("X didn’t let you in. Try again.")}
          navigateToSignUp={() => onReturn()}
        />
      )}
    </>
  );
}

const XLogo = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);
