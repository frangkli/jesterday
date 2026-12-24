import { db } from "../db.ts";
import { startUpload } from "../media/upload.ts";
import { signedIn } from "./base.ts";
import { todo } from "./todo.ts";

export const media = {
  start: signedIn.media.start.handler(({ context, input }) =>
    startUpload(db(), context.viewer, input),
  ),
  link: signedIn.media.link.handler(todo),
};
