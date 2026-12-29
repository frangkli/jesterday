import { useNavigate } from "@tanstack/react-router";
import { type RefObject, useState } from "react";

import { postLink } from "#/features/feed/row.tsx";
import { settled } from "#/lib/media/uploads.ts";
import { explain } from "#/lib/query-client.ts";
import { useReply } from "#/lib/replies.ts";
import { toast } from "#/lib/toast.ts";
import type { PlainPost } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { useCompose } from "#/state/compose.tsx";
import { lastLink } from "#/state/draft.ts";
import { bringBackReply, forgetReply, readReply, sendOffReply } from "#/state/reply-drafts.ts";

interface SendReplyOptions {
  /** On the page of the post, and not in a dialog. */
  isOnPage: boolean;
  field: RefObject<HTMLTextAreaElement | null>;
  onSent?: () => void;
}

/**
 * Sends what is written as an answer to a post, once its photos have gone up. It is on the page at
 * once, and comes back into the field when it didn't get there.
 */
export function useSendReply(post: PlainPost, { isOnPage, field, onSent }: SendReplyOptions) {
  const { setAnswering } = useCompose();
  const navigate = useNavigate();
  const reply = useReply();
  const [isWaiting, setWaiting] = useState(false);

  const send = async () => {
    const unsaved = readReply(post.id)
      .media.filter(({ saved }) => !saved)
      .map(({ key }) => key);
    if (unsaved.length > 0) {
      setWaiting(true);
      await settled(unsaved);
      setWaiting(false);
      // Whoever closed it meanwhile didn't want to send it any more.
      if (!field.current) return;
    }
    const written = readReply(post.id);
    const files = written.media.flatMap(({ saved, alt }) => (saved ? [{ ...saved, alt }] : []));
    if (files.length < written.media.length) {
      toast("Something didn’t upload. Try it again or remove it.", undefined, "note");
      return;
    }
    const { text, closedLink } = written;
    const noLink = files.length === 0 && closedLink !== null && lastLink(text) === closedLink;
    const sentAs = written.sentAs ?? { id: newId(), replies: post.counts.replies + 1 };
    const sent = sendOffReply(post.id, sentAs);
    const answer = { ...sentAs, text: text.trim(), media: files, noLink };
    reply(post, answer, {
      onDone: () => {
        forgetReply(post.id);
        // On its page it stands right below.
        if (!isOnPage)
          toast(`Replied to ${post.author.name}`, {
            label: "View",
            onClick: () => void navigate(postLink(post)),
          });
      },
      onError: (error) => {
        bringBackReply(post.id, sent);
        const words = explain(error, "Your reply didn’t go out.");
        const open = { label: "Open", onClick: () => setAnswering(post) };
        // Not needed while the box is still there.
        toast(words, isOnPage && field.current ? undefined : open, "note");
      },
    });
    if (isOnPage) field.current?.focus();
    onSent?.();
  };

  return { isWaiting, send };
}
