import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { cn } from "#/lib/cn.ts";
import { cutOut } from "#/lib/media/crop.ts";
import { MOST_ZOOM } from "#/lib/zoom.ts";
import { Button } from "#/ui/button.tsx";
import { DialogBody, DialogButtons } from "#/ui/shared-dialog.tsx";

import { createMover } from "./photo-mover.ts";

/** What a profile keeps of its two pictures. */
const SIZES = {
  round: { width: 512, height: 512 },
  wide: { width: 1500, height: 500 },
} as const;
export type Shape = keyof typeof SIZES;

/** How far the arrow keys go. */
const STEP = 16;
interface PhotoCropProps {
  picture: ImageBitmap;
  /** The same picture as an address, to show it. */
  url: string;
  shape: Shape;
  onDone: (file: Blob, size: { width: number; height: number }) => void;
  onCancel: () => void;
}

/** Choosing which part of a picture to keep: pull it around under the frame, and zoom in and out. */
export function PhotoCrop({ picture, url, shape, onDone, onCancel }: PhotoCropProps) {
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [zoom, setZoom] = useState(1);
  const [isDone, setDone] = useState(false);
  const [mover] = useState(() => createMover(picture, setZoom));

  useEffect(() => {
    if (!stage.current || !frame.current || !image.current) return;
    // It is still sliding in, and scrolling to it would put it in the wrong place.
    stage.current.focus({ preventScroll: true });
    return mover.attach(stage.current, frame.current, image.current);
  }, [mover]);

  const finish = async () => {
    setDone(true);
    const area = mover.chosen();
    // Never larger than what is there.
    const scale = Math.min(1, area.width / SIZES[shape].width);
    const size = {
      width: Math.max(1, Math.round(SIZES[shape].width * scale)),
      height: Math.max(1, Math.round(SIZES[shape].height * scale)),
    };
    onDone(await cutOut(picture, area, size), size);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    if (by) mover.pan((by[0] ?? 0) * STEP, (by[1] ?? 0) * STEP);
    else if (event.key === "+" || event.key === "=") mover.zoomBy(1.15);
    else if (event.key === "-") mover.zoomBy(1 / 1.15);
    else return;
    event.preventDefault();
  };

  return (
    <>
      <DialogBody className="flex flex-col overflow-hidden! pb-4">
        <div
          ref={stage}
          role="group"
          tabIndex={0}
          aria-label="Position of the picture. Move it with the arrow keys, zoom with plus and minus."
          onKeyDown={onKeyDown}
          onPointerDown={mover.hold}
          className="[container-type:size] relative -mx-5 flex min-h-0 grow cursor-grab touch-none items-center justify-center overflow-hidden bg-track select-none focus-visible:outline-offset-[-2px] active:cursor-grabbing max-tablet:-mx-4"
        >
          <img
            ref={image}
            src={url}
            alt=""
            draggable={false}
            className="pointer-events-none absolute top-1/2 left-1/2 max-w-none origin-center will-change-transform"
          />
          {/* What is outside the frame stays in sight, but steps back. */}
          <div
            ref={frame}
            className={cn(
              "pointer-events-none relative shadow-[0_0_0_1.5px_rgb(255_255_255/0.9),0_0_0_999px_color-mix(in_srgb,var(--floating)_72%,transparent)]",
              shape === "round"
                ? "size-[calc(min(100cqw,100cqh)-48px)] rounded-full"
                : "mx-5 aspect-3/1 w-full rounded-xl max-tablet:mx-4",
            )}
          />
        </div>
        <label className="mt-4 flex shrink-0 items-center gap-4 text-14 text-ink-2">
          Zoom
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={Math.log(zoom) / Math.log(MOST_ZOOM)}
            onChange={(event) => mover.zoomTo(MOST_ZOOM ** Number(event.target.value))}
            aria-valuetext={`${Math.round(zoom * 100)}%`}
            className="h-8 min-w-0 grow accent-ink"
          />
        </label>
      </DialogBody>
      <DialogButtons>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="solid" disabled={isDone} onClick={() => void finish()}>
          Use it
        </Button>
      </DialogButtons>
    </>
  );
}
