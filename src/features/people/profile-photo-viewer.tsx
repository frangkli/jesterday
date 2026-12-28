import { Dialog } from "@base-ui/react/dialog";
import { type CSSProperties, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { useLayer } from "#/lib/layers.ts";
import { scaled } from "#/lib/use-media.ts";
import { IconButton } from "#/ui/button.tsx";
import { CloseIcon } from "#/ui/icons.tsx";

import { profilePhoto, type ProfilePhotoProps } from "./profile-photo.tsx";

const ROUND = 400;
const WIDE = 1200;

/** As wide as it is kept, or as the screen allows. */
function widthOf(ratio: number) {
  if (ratio === 1) return Math.min(ROUND, innerWidth - 48);
  return innerWidth < scaled(720) ? innerWidth : Math.min(WIDE, innerWidth - 176);
}

interface Home extends CSSProperties {
  "--home"?: string;
  "--home-scale"?: number;
}

/** From the middle of the screen back to its place on the page. Without a place it only fades. */
function wayHome(place: Element | undefined): Home {
  if (!place || matchMedia("(prefers-reduced-motion: reduce)").matches) return {};
  const { left, top, width, height } = place.getBoundingClientRect();
  return {
    "--home": `${left + width / 2 - innerWidth / 2}px ${top + height / 2 - innerHeight / 2}px`,
    "--home-scale": width / widthOf(Math.round(width / height)),
  };
}

/** Someone's photo or banner over the whole page. It comes from its place there and goes back to it. */
export function ProfilePhotoViewer() {
  const [isOpen, setOpen] = useState(false);
  const [home, setHome] = useState<Home>({});
  useLayer(isOpen, () => profilePhoto.close());
  return (
    <Dialog.Root
      handle={profilePhoto}
      onOpenChange={(next, { trigger }) => {
        setOpen(next);
        // Measured again on the way back: the page may have another size by then.
        setHome(wayHome(trigger));
      }}
    >
      {({ payload }) => (
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-page transition-opacity duration-220 ease-soft data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup
            style={home}
            // Hiding takes as long as the way back, so it is there until the photo has landed.
            className="group/viewer fixed inset-0 z-50 flex items-center justify-center transition-[visibility,opacity] duration-380 outline-none data-ending-style:invisible motion-reduce:duration-120 motion-reduce:data-ending-style:opacity-0 motion-reduce:data-starting-style:opacity-0"
          >
            {payload && <Photo {...payload} />}
          </Dialog.Popup>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}

function Photo({ src, label, shape }: ProfilePhotoProps) {
  const ratio = shape === "round" ? 1 : 3;
  return (
    <>
      <Dialog.Title className="sr-only">{label}</Dialog.Title>
      <Dialog.Close tabIndex={-1} aria-label="Close" className="absolute inset-0 cursor-zoom-out" />
      <span
        style={{ width: widthOf(ratio), aspectRatio: ratio }}
        className={cn(
          "photo-edge pointer-events-none relative block bg-share transition-[translate,scale] duration-380 ease-out",
          "group-data-ending-style/viewer:[translate:var(--home)] group-data-ending-style/viewer:[scale:var(--home-scale)] group-data-starting-style/viewer:[translate:var(--home)] group-data-starting-style/viewer:[scale:var(--home-scale)]",
          shape === "round" ? "rounded-full" : "rounded-xl max-tablet:rounded-none",
        )}
      >
        <img
          src={src}
          alt={label}
          className="size-full rounded-[inherit] object-cover dark:brightness-92"
        />
      </span>
      <Dialog.Close
        render={
          <IconButton
            label="Close"
            className="absolute! top-[calc(env(safe-area-inset-top)+--spacing(4))] right-4 group-data-ending-style/viewer:opacity-0 group-data-starting-style/viewer:opacity-0 max-tablet:top-[calc(env(safe-area-inset-top)+--spacing(1))] max-tablet:right-1.5"
          >
            <CloseIcon />
          </IconButton>
        }
      />
    </>
  );
}
