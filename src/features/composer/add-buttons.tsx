import { type ReactNode, useRef } from "react";

import { useMe } from "#/lib/me.ts";
import { ACCEPTED } from "#/lib/media/uploads.ts";
import { LIMITS } from "#/shared/limits.ts";
import type { Attachment } from "#/state/draft.ts";
import { IconButton } from "#/ui/button.tsx";
import { GifIcon, PhotoIcon } from "#/ui/icons.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

interface AddButtonsProps {
  media: Attachment[];
  disabled: boolean;
  onFiles: (files: File[]) => void;
  onGif: () => void;
  /** What else can be added. */
  children?: ReactNode;
}

/** What goes with the words: photos, a video or a GIF. */
export function AddButtons({ media, disabled, onFiles, onGif, children }: AddButtonsProps) {
  const { features } = useMe();
  const input = useRef<HTMLInputElement>(null);
  const hasRoom =
    media.length < LIMITS.mediaPerPart && media.every(({ shown }) => shown.kind === "image");
  return (
    <div className="flex shrink-0 max-[359px]:*:-mr-1">
      <input
        ref={input}
        type="file"
        accept={ACCEPTED}
        multiple
        hidden
        onChange={({ target }) => {
          onFiles([...(target.files ?? [])]);
          // So that the same file can be chosen again.
          target.value = "";
        }}
      />
      <Tooltip label="Photo or video">
        <IconButton
          label="Add a photo or video"
          disabled={disabled || !hasRoom}
          onClick={() => input.current?.click()}
        >
          <PhotoIcon />
        </IconButton>
      </Tooltip>
      {features.klipyKey && (
        <Tooltip label="GIF">
          <IconButton
            label="Add a GIF"
            disabled={disabled || media.length > 0}
            onClick={onGif}
            // The narrowest phones have no room for a fourth one.
            className="max-[359px]:hidden"
          >
            <GifIcon />
          </IconButton>
        </Tooltip>
      )}
      {children}
    </div>
  );
}
