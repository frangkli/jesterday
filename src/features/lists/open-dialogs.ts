import type { List, Person } from "#/shared/contract.ts";
import { createDialog } from "#/ui/shared-dialog.tsx";

// What is in them is in list-dialogs.tsx, which the page doesn’t wait for.

/** Which of your lists someone is in. */
export const listPicker = createDialog<Person>();
/** A new list, or one of yours to change. */
export const listForm = createDialog<{ list?: List }>();
