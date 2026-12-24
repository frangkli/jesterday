import { WHO_CAN_REPLY } from "#/features/feed/post-actions.tsx";
import type { PlainPost } from "#/shared/contract.ts";

import { ReplyForm } from "./reply-form.tsx";

/** Under a post on its own page: room to answer it, or why you can't. */
export const ReplyBox = ({ post }: { post: PlainPost }) =>
  post.canReply ? (
    <ReplyForm key={post.id} post={post} place="page" />
  ) : (
    <p className="border-y border-line py-3.5 text-14 text-ink-3 max-tablet:mx-4">
      {WHO_CAN_REPLY[post.replyPolicy]}
    </p>
  );
