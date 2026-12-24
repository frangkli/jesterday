import type { ReplyPolicy } from "#/shared/contract.ts";

/** Who can reply to a post, as its author chooses it. */
export const REPLY_POLICIES = [
  { value: "everyone", label: "Everyone" },
  { value: "following", label: "People you follow" },
  { value: "mentioned", label: "People you mention" },
] as const satisfies { value: ReplyPolicy; label: string }[];
