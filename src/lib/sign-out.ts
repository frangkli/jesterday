import type { Me } from "#/shared/contract.ts";

import { saveAllDrafts } from "./drafts.ts";
import { signOutLocally } from "./local.ts";
import { startOver } from "./session.ts";
import { forgetPerson } from "./storage.ts";

/** Signs out in every tab of this browser and goes to the welcome page. Drafts go to the account. */
export function signOut({ person, features: { local } }: Me) {
  const leave = async () => {
    if (person) await saveAllDrafts(person.id);
    // The empty function keeps Clerk from going anywhere by itself.
    await window.Clerk?.signOut(() => {});
    if (local) await signOutLocally();
    if (person) forgetPerson(person.id);
  };
  return startOver("/", leave, "left");
}
