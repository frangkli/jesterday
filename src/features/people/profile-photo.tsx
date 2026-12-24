import { Dialog } from "@base-ui/react/dialog";
import type { ReactNode } from "react";

import { cn } from "#/lib/cn.ts";

export interface ProfilePhotoProps {
  src: string;
  /** "Photo of Marta Ruiz" */
  label: string;
  /** A profile has one of each: a round square of its owner, and a wide one across the page. */
  shape: "round" | "wide";
}

export const profilePhoto = Dialog.createHandle<ProfilePhotoProps>();

/** Opens large. The viewer itself is in profile-photo-viewer.tsx. */
export const ProfilePhoto = ({
  children,
  className,
  ...photo
}: ProfilePhotoProps & { children: ReactNode; className?: string }) => (
  <Dialog.Trigger
    handle={profilePhoto}
    payload={photo}
    render={
      <button
        type="button"
        aria-label={`Open ${photo.label}`}
        className={cn(
          // It is out of its place while it is open, and there again once it has flown back.
          "block cursor-zoom-in transition-opacity delay-380 duration-0 data-popup-open:opacity-0 data-popup-open:delay-0",
          className,
        )}
      >
        {children}
      </button>
    }
  />
);
