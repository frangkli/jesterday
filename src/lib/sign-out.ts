import type { Me } from "#/shared/contract.ts";

import { signOutLocally } from "./local.ts";
import { startOver } from "./session.ts";

/** Signs out in every tab of this browser and goes to the welcome page. */
export const signOut = ({ local }: Me["features"]) =>
  startOver("/", async () => {
    // The empty function keeps Clerk from going anywhere by itself.
    await window.Clerk?.signOut(() => {});
    if (local) await signOutLocally();
  });
