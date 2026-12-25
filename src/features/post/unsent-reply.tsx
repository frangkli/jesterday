import { copyWords } from "#/lib/copy.ts";
import { useMe } from "#/lib/me.ts";
import { useReplyDraft } from "#/state/reply-drafts.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";

/** What someone was writing when the post was deleted. It can’t be sent any more, only taken along. */
export function UnsentReply({ postId }: { postId: string }) {
  const { person: me } = useMe();
  const { text } = useReplyDraft(postId);
  if (!me || !text) return null;
  return (
    <section
      aria-label="Your reply"
      className="mt-4 flex items-start gap-3 border-y border-line py-3 max-tablet:mx-4"
    >
      <Avatar person={me} size={40} />
      <div className="min-w-0 grow">
        <p className="text-14 text-ink-3">Your reply wasn’t sent.</p>
        <p dir="auto" className="mt-0.5 text-15 wrap-break-word whitespace-pre-wrap">
          {text}
        </p>
      </div>
      <Button size={32} onClick={() => void copyWords(text)}>
        Copy
      </Button>
    </section>
  );
}
