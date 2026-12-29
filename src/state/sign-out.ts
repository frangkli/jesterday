import { signOutLocally } from "#/lib/local.ts";
import { explain } from "#/lib/query-client.ts";
import { startOver } from "#/lib/session.ts";
import { forgetPerson } from "#/lib/storage.ts";
import { toast } from "#/lib/toast.ts";
import type { Me } from "#/shared/contract.ts";

import { saveAllDrafts } from "./account-drafts.ts";

/**
 * Signs out in every tab of this browser and goes to the welcome page. Drafts go to the account.
 * Returns whether it worked. When it didn't, it has said so.
 */
export function signOut({ person, features: { local } }: Me) {
  const leave = async () => {
    if (person) await saveAllDrafts(person.id);
    // The empty function keeps Clerk from going anywhere by itself.
    await window.Clerk?.signOut(() => {});
    if (local) await signOutLocally();
    if (person) forgetPerson(person.id);
  };
  return startOver("/", leave, "left").then(
    () => true,
    (error: unknown) => {
      toast(explain(error, "You’re still signed in."), undefined, "note");
      return false;
    },
  );
}
