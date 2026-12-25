import { ClerkProvider, useAuth } from "@clerk/tanstack-react-start";
import { type ReactNode, useEffect, useRef } from "react";

import { useMe } from "#/lib/me.ts";
import { reloadForSession } from "#/lib/session.ts";

/**
 * What needs Clerk stands inside this. It fetches Clerk's own code, so it is only on the sign-in
 * page and, as `KeepSession`, on the pages of someone who is signed in. Readers do without.
 */
export function Clerk({ children, hasDialogs }: { children: ReactNode; hasDialogs: boolean }) {
  const { features } = useMe();
  return (
    <ClerkProvider
      publishableKey={features.clerkKey ?? undefined}
      signInUrl="/sign-in"
      signUpUrl="/sign-in"
      // Its dialogs ask people who look like robots to prove that they aren't.
      prefetchUI={hasDialogs}
    >
      {children}
    </ClerkProvider>
  );
}

/** Renews the session while a page is open. */
export default function KeepSession() {
  return (
    <Clerk hasDialogs={false}>
      <EndWithSession />
    </Clerk>
  );
}

/** When the session ends somewhere else, such as on another device, the page starts over without it. */
function EndWithSession() {
  const { isSignedIn } = useAuth();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (isSignedIn) wasSignedIn.current = true;
    else if (wasSignedIn.current && isSignedIn === false) reloadForSession();
  }, [isSignedIn]);
  return null;
}
