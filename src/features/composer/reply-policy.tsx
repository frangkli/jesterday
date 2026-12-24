import type { ReplyPolicy } from "#/shared/contract.ts";
import { Menu, MenuChoice } from "#/ui/menu.tsx";

/** Who can reply, as the author of a post chooses it. */
export const REPLY_POLICIES = [
  { value: "everyone", label: "Everyone" },
  { value: "following", label: "People you follow" },
  { value: "mentioned", label: "People you mention" },
] as const satisfies { value: ReplyPolicy; label: string }[];

const WORDS: Record<ReplyPolicy, string> = {
  everyone: "Everyone can reply.",
  following: "Only people you follow can reply.",
  mentioned: "Only people you mention can reply.",
};

interface ReplyPolicyMenuProps {
  value: ReplyPolicy;
  onChange: (value: ReplyPolicy) => void;
}

/** A sentence that says who can reply, and changes it when pressed. */
export const ReplyPolicyMenu = ({ value, onChange }: ReplyPolicyMenuProps) => (
  <Menu
    className="min-w-48"
    trigger={
      <button
        type="button"
        aria-label={`${WORDS[value]} Change it`}
        className="hit rounded-[3px] text-ink-2 underline decoration-ink/30 underline-offset-2 transition-colors duration-140 hover:text-ink hover:decoration-ink data-popup-open:text-ink"
      >
        {WORDS[value]}
      </button>
    }
  >
    <MenuChoice closeOnClick value={value} onChange={onChange} options={REPLY_POLICIES} />
  </Menu>
);
