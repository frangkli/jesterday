import { LIMITS } from "#/shared/limits.ts";
import type { Attachment } from "#/state/draft.ts";
import { Button, IconButton } from "#/ui/button.tsx";
import type { DialogHandle } from "#/ui/dialog-handle.ts";
import { ChevronLeftIcon, ChevronRightIcon } from "#/ui/icons.tsx";
import { DialogBody, DialogButtons, SharedDialog } from "#/ui/shared-dialog.tsx";
import { TextField } from "#/ui/text-field.tsx";

import { isFilm, nameOf } from "./attachments.tsx";

export interface Describing {
  /** The one it opens with. */
  key: string;
}

interface DescribeDialogProps {
  handle: DialogHandle<Describing>;
  media: Attachment[];
  onDescribe: (key: string, alt: string) => void;
}

/** One photo as large as fits, and room to say what is in it. What is typed is kept at once. */
export const DescribeDialog = ({ handle, media, onDescribe }: DescribeDialogProps) => (
  <SharedDialog handle={handle} title="Description" className="tablet:max-w-130">
    {({ key }, close) => {
      const index = media.findIndex((one) => one.key === key);
      const one = media[index];
      if (!one) return null;
      const go = (to: Attachment) => handle.openWithPayload({ key: to.key });
      const [before, after] = [media[index - 1], media[index + 1]];
      return (
        <>
          <DialogBody>
            <Preview one={one} />
            <TextField
              // Another photo, another field, with a history of its own.
              key={one.key}
              isLong
              label={`For people who can’t see the ${nameOf(one) === "GIF" ? "GIF" : nameOf(one).toLowerCase()}`}
              value={one.alt}
              maxLength={LIMITS.altLength}
              onChange={(alt) => onDescribe(one.key, alt)}
              className="mt-4"
            />
          </DialogBody>
          <DialogButtons>
            {media.length > 1 && (
              <div className="mr-auto flex items-center gap-1 max-tablet:max-w-37">
                <IconButton
                  label="Previous photo"
                  disabled={!before}
                  onClick={() => before && go(before)}
                >
                  <ChevronLeftIcon />
                </IconButton>
                <span className="text-13 whitespace-nowrap text-ink-3 tabular-nums">
                  {index + 1} of {media.length}
                </span>
                <IconButton label="Next photo" disabled={!after} onClick={() => after && go(after)}>
                  <ChevronRightIcon />
                </IconButton>
              </div>
            )}
            <Button variant="solid" onClick={close}>
              Done
            </Button>
          </DialogButtons>
        </>
      );
    }}
  </SharedDialog>
);

const whole = "mx-auto max-h-[min(44dvh,420px)] max-w-full rounded-xl object-contain";

function Preview({ one: { shown } }: { one: Attachment }) {
  // Nobody has written captions for something that isn't posted yet.
  // oxlint-disable jsx-a11y/media-has-caption
  if (isFilm(shown))
    return <video src={shown.url} autoPlay muted loop playsInline className={whole} />;
  if (shown.kind === "video")
    return (
      <video
        src={shown.url}
        poster={shown.poster ?? undefined}
        controls
        playsInline
        className={whole}
      />
    );
  // oxlint-enable jsx-a11y/media-has-caption
  return (
    <img
      src={shown.url}
      alt=""
      width={shown.width}
      height={shown.height}
      className={whole}
      style={{ width: "auto", height: "auto" }}
    />
  );
}
