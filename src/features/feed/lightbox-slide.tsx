import * as m from "motion/react-m";

import { photoSpring } from "#/lib/motion.ts";
import type { Media } from "#/shared/contract.ts";
import { Picture } from "#/ui/picture.tsx";

import type { Box } from "./lightbox.tsx";

interface SlideProps {
  photo: Media;
  box: Box;
  /** Where its turn is in the row. */
  left: number;
  /** For the photo that was pressed: its place on the page. */
  opensFrom: Box | "nowhere" | null;
  isCurrent: boolean;
  returnTo: Box | null;
  isStill: boolean;
  radius: number;
}

/** Flies from its place on the page to the middle of the screen, and back into it. */
export function Slide(props: SlideProps) {
  const { photo, box, left, opensFrom, isCurrent, returnTo, isStill, radius } = props;
  const open = { ...box, borderRadius: radius, opacity: 1, scale: 1 };
  const closed =
    opensFrom === "nowhere" || isStill
      ? { ...open, opacity: 0, scale: isStill ? 1 : 0.97 }
      : { ...open, ...opensFrom, borderRadius: 12 };
  return (
    <div aria-hidden={!isCurrent} className="absolute inset-y-0" style={{ left }}>
      <m.div
        className="absolute overflow-hidden"
        custom={returnTo}
        variants={{
          closed,
          open,
          leave: (to: Box | null) => {
            if (!isCurrent) return { opacity: 0, transition: { duration: 0 } };
            if (isStill || !to) return { opacity: 0, transition: { duration: 0.12 } };
            return { ...to, borderRadius: 12, transition: photoSpring };
          },
        }}
        initial={opensFrom ? "closed" : false}
        animate="open"
        exit="leave"
        transition={isStill ? { duration: 0.12 } : photoSpring}
      >
        {/* The small copy is already here, and shows until the large one is, or when that fails. */}
        <span
          className="block size-full bg-cover bg-center"
          style={{
            backgroundColor: photo.color ?? undefined,
            backgroundImage: `url("${photo.small}")`,
          }}
        >
          <Picture
            src={photo.url}
            alt={photo.alt}
            draggable={false}
            data-undo={`[data-photo="${photo.id}"]`}
            className="size-full object-cover"
          />
        </span>
      </m.div>
    </div>
  );
}
