import type { Person } from "#/shared/contract.ts";
import { ask } from "#/ui/ask.ts";

/** Says what a block does before it happens. */
export const askToBlock = ({ name }: Person, onConfirm: () => void) =>
  ask({
    title: `Block ${name}?`,
    body: "Neither of you will see the other’s posts, and you stop following each other. They can tell when they open your profile.",
    confirm: "Block",
    onConfirm,
  });
