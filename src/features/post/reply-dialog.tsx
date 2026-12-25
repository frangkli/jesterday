import { useState } from "react";

import { WritingDialog } from "#/features/composer/writing-dialog.tsx";
import { useIsPhone } from "#/lib/use-media.ts";
import { useCompose } from "#/state/compose.tsx";
import { useLayer } from "#/state/layers.ts";

import { ReplyForm } from "./reply-form.tsx";

/** For answering a post without leaving the feed. What is written stays when it is closed. */
export function ReplyDialog() {
  const isPhone = useIsPhone();
  const { answering, setAnswering, takePrevious } = useCompose();
  // Still there while the dialog goes away.
  const [post, setPost] = useState(answering);
  if (answering && answering !== post) setPost(answering);
  const close = () => setAnswering(null);
  useLayer(answering !== null, close);
  return (
    <WritingDialog open={answering !== null} onClose={close} title="Reply" returnTo={takePrevious}>
      {post && (
        <ReplyForm key={post.id} post={post} place={isPhone ? "screen" : "dialog"} onSent={close} />
      )}
    </WritingDialog>
  );
}
