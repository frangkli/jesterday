import { db } from "../db.ts";
import { previewLink } from "../media/link.ts";
import { startUpload } from "../media/upload.ts";
import { signedIn } from "./base.ts";

export const media = {
  start: signedIn.media.start.handler(({ context, input }) =>
    startUpload(db(), context.viewer, input),
  ),
  link: signedIn.media.link.handler(({ context, input }) =>
    previewLink(db(), context.viewer, input.url),
  ),
};
