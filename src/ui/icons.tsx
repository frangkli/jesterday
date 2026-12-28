import type { ReactNode, SVGProps } from "react";

import { cn } from "#/lib/cn.ts";

/**
 * One drawn set. Three grids, one 1.5px line on all of them, so an 18px heart under a post
 * and a 20px house in the navigation have the same weight. Icons that come in pairs share one
 * outline: the filled version is the same path with its inside coloured in.
 */
interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  filled?: boolean;
}

/** Grows with the words beside it. Weighs nothing, so a size on the icon itself comes first. */
const sizes = {
  12: "[:where(&)]:size-3",
  16: "[:where(&)]:size-4",
  18: "[:where(&)]:size-4.5",
  20: "[:where(&)]:size-5",
} as const;

function icon(size: keyof typeof sizes, draw: (filled: boolean) => ReactNode) {
  return function Icon({ filled = false, className, ...props }: IconProps) {
    return (
      <svg
        aria-hidden
        viewBox={`0 0 ${size} ${size}`}
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(sizes[size], className)}
        {...props}
      >
        {draw(filled)}
      </svg>
    );
  };
}

/** A detail that turns into a gap when the shape around it is filled. */
const cut = (filled: boolean) => (filled ? "var(--icon-cut, var(--page))" : "currentColor");

/* Under posts, 18px */
export const ReplyIcon = icon(18, () => (
  <path d="M9.1 2.65a6.35 6.35 0 1 1-2.93 11.98l-2.7.73a.55.55 0 0 1-.68-.67l.7-2.62A6.35 6.35 0 0 1 9.1 2.65Z" />
));
export const RepostIcon = icon(18, () => (
  <>
    <path d="m11.9 2.6 2.6 2.5-2.6 2.5" />
    <path d="M14.3 5.1H6.1a3 3 0 0 0-3 3v.65" />
    <path d="m6.1 15.4-2.6-2.5 2.6-2.5" />
    <path d="M3.7 12.9h8.2a3 3 0 0 0 3-3v-.65" />
  </>
));
export const HeartIcon = icon(18, () => (
  <path d="M9 15.1c-.22 0-.44-.07-.63-.2C5.2 12.8 2.4 10.2 2.4 7.05c0-2.1 1.6-3.7 3.55-3.7 1.23 0 2.35.62 3.05 1.67.7-1.05 1.82-1.67 3.05-1.67 1.95 0 3.55 1.6 3.55 3.7 0 3.15-2.8 5.75-5.97 7.85-.19.13-.41.2-.63.2Z" />
));
export const SaveIcon = icon(18, () => (
  <path d="M4.25 4.6c0-.97.78-1.75 1.75-1.75h6c.97 0 1.75.78 1.75 1.75v9.7a.6.6 0 0 1-.95.49L9 12.05l-3.8 2.74a.6.6 0 0 1-.95-.49V4.6Z" />
));
export const MoreIcon = icon(18, () => (
  <g fill="currentColor" stroke="none">
    <circle cx="3.6" cy="9" r="1.35" />
    <circle cx="9" cy="9" r="1.35" />
    <circle cx="14.4" cy="9" r="1.35" />
  </g>
));

/* Navigation and tools, 20px */
export const HomeIcon = icon(20, (filled) => (
  <>
    <path d="M3.25 8.95c0-.47.21-.91.57-1.2l5.2-4.3a1.55 1.55 0 0 1 1.96 0l5.2 4.3c.36.29.57.73.57 1.2v5.8c0 1.1-.9 2-2 2h-9.5a2 2 0 0 1-2-2v-5.8Z" />
    <path d="M8 13.25h4" stroke={cut(filled)} />
  </>
));
export const SearchIcon = icon(20, (filled) => (
  <>
    <circle cx="9" cy="9" r="5.75" fill={filled ? "currentColor" : "none"} />
    <path d="m13.3 13.3 3.45 3.45" strokeWidth={filled ? 2 : 1.5} />
  </>
));
export const BellIcon = icon(20, () => (
  <>
    <path d="M10 2.75a5.1 5.1 0 0 0-5.1 5.1v2.3c0 .5-.14.98-.41 1.4l-.9 1.44a.8.8 0 0 0 .68 1.21h11.46a.8.8 0 0 0 .68-1.21l-.9-1.44a2.6 2.6 0 0 1-.41-1.4v-2.3a5.1 5.1 0 0 0-5.1-5.1Z" />
    <path d="M8 16.6c.5.6 1.2.95 2 .95s1.5-.35 2-.95" fill="none" />
  </>
));
export const CalendarIcon = icon(20, (filled) => (
  <>
    <rect x="3.25" y="4.25" width="13.5" height="12.5" rx="2.5" />
    <path d="M3.25 8.25h13.5" stroke={cut(filled)} />
    <path d="M7 2.75v2.5M13 2.75v2.5" />
  </>
));
export const BookmarkIcon = icon(20, () => (
  <path d="M4.75 5c0-1.1.9-2 2-2h6.5c1.1 0 2 .9 2 2v11.3a.65.65 0 0 1-1.03.53L10 13.75l-4.22 3.08a.65.65 0 0 1-1.03-.53V5Z" />
));
export const PersonIcon = icon(20, () => (
  <>
    <circle cx="10" cy="6.5" r="3.5" />
    <path d="M10 12.5c-3 0-5.35 1.4-6.2 3.35-.3.7.3 1.4 1.07 1.4h10.26c.77 0 1.37-.7 1.07-1.4C15.35 13.9 13 12.5 10 12.5Z" />
  </>
));
export const PlusIcon = icon(20, () => <path d="M10 4.25v11.5M4.25 10h11.5" />);
export const PhotoIcon = icon(20, () => (
  <>
    <rect x="3.25" y="3.75" width="13.5" height="12.5" rx="2.5" />
    <circle cx="7.4" cy="7.9" r="1.15" />
    <path d="m3.6 14.4 2.95-2.75c.5-.47 1.28-.47 1.79 0l1.5 1.4 2.3-2.4a1.3 1.3 0 0 1 1.86-.02l2.6 2.62" />
  </>
));
export const GifIcon = icon(20, () => (
  <>
    <rect x="2.75" y="4.25" width="14.5" height="11.5" rx="2.5" />
    <path
      d="M8.35 8.75a1.35 1.35 0 0 0-1.1-.55c-.95 0-1.6.75-1.6 1.8s.65 1.8 1.6 1.8c.85 0 1.35-.55 1.35-1.4H7.4M10.55 8.2v3.6M12.5 11.8V8.2h2.1M12.5 10.1h1.8"
      strokeWidth={1.25}
    />
  </>
));
export const PollIcon = icon(20, () => (
  <>
    <rect x="3.25" y="10.25" width="2.5" height="6.5" rx="1.1" />
    <rect x="8.75" y="3.25" width="2.5" height="13.5" rx="1.1" />
    <rect x="14.25" y="7" width="2.5" height="9.75" rx="1.1" />
  </>
));
export const BackIcon = icon(20, () => (
  <>
    <path d="M15.75 10H4.5" />
    <path d="M9.1 4.9 4.1 10l5 5.1" />
  </>
));
export const CloseIcon = icon(20, () => <path d="m5.5 5.5 9 9M14.5 5.5l-9 9" />);
export const TrashIcon = icon(20, () => (
  <>
    <path d="M3.75 5.5h12.5" />
    <path d="M7.75 5.25V4.5c0-.97.78-1.75 1.75-1.75h1c.97 0 1.75.78 1.75 1.75v.75" />
    <path d="m5.25 5.75.55 9.1a2 2 0 0 0 2 1.9h4.4a2 2 0 0 0 2-1.9l.55-9.1" />
  </>
));

/* Inside menus and next to small text, 16px */
export const CheckIcon = icon(16, () => <path d="m3.4 8.5 2.95 2.95L12.6 5" />);
export const ChevronDownIcon = icon(16, () => <path d="m4.75 6.5 3.25 3.25 3.25-3.25" />);
export const ChevronLeftIcon = icon(16, () => <path d="M9.5 4.5 6 8l3.5 3.5" />);
export const ChevronRightIcon = icon(16, () => <path d="M6.5 4.5 10 8l-3.5 3.5" />);
export const ChevronsIcon = icon(16, () => (
  <path d="M5.25 6 8 3.4 10.75 6M5.25 10 8 12.6 10.75 10" />
));
export const SmallBackIcon = icon(16, () => (
  <>
    <path d="M13 8H3.5" />
    <path d="M7.1 4.1 3.2 8l3.9 3.9" />
  </>
));
export const SmallCalendarIcon = icon(16, () => (
  <>
    <rect x="2.5" y="3.5" width="11" height="10" rx="2.25" />
    <path d="M2.75 6.75h10.5M5.5 2v2.25M10.5 2v2.25" />
  </>
));
export const SmallSearchIcon = icon(16, () => (
  <>
    <circle cx="7.25" cy="7.25" r="4.5" />
    <path d="m10.6 10.6 2.9 2.9" />
  </>
));
export const SmallCloseIcon = icon(16, () => <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />);
export const LinkIcon = icon(16, () => (
  <>
    <path d="M6.7 9.3a2.7 2.7 0 0 0 3.8 0l2.1-2.1a2.7 2.7 0 0 0-3.8-3.8l-.9.9" />
    <path d="M9.3 6.7a2.7 2.7 0 0 0-3.8 0L3.4 8.8a2.7 2.7 0 0 0 3.8 3.8l.9-.9" />
  </>
));
export const MuteIcon = icon(16, () => (
  <path d="M8 3.25 5 5.75H3.25a.75.75 0 0 0-.75.75v3c0 .41.34.75.75.75H5l3 2.5v-9.5ZM11 6.5l3 3M14 6.5l-3 3" />
));
export const FlagIcon = icon(16, () => (
  <path d="M3.75 13.75V3.1c1.5-.75 2.85-.5 4.25.1s2.75.75 4.25.1v5.9c-1.5.65-2.85.5-4.25-.1s-2.75-.85-4.25-.1" />
));
export const QuoteIcon = icon(16, () => (
  <>
    <path d="M6.6 4.25c-2.1.6-3.35 2.2-3.35 4.55v2.1c0 .5.4.9.9.9h1.7c.5 0 .9-.4.9-.9V9.2c0-.5-.4-.9-.9-.9h-2.5" />
    <path d="M12.6 4.25c-2.1.6-3.35 2.2-3.35 4.55v2.1c0 .5.4.9.9.9h1.7c.5 0 .9-.4.9-.9V9.2c0-.5-.4-.9-.9-.9h-2.5" />
  </>
));
export const SmallReplyIcon = icon(16, () => (
  <path d="M8.1 2.6a5.5 5.5 0 1 1-2.54 10.38l-2.2.6a.5.5 0 0 1-.61-.61l.57-2.13A5.5 5.5 0 0 1 8.1 2.6Z" />
));
export const ShareIcon = icon(16, () => (
  <>
    <path d="M8 9.75V2.6M5.4 5 8 2.4 10.6 5" />
    <path d="M3.25 8.5v3c0 1.1.9 2 2 2h5.5a2 2 0 0 0 2-2v-3" />
  </>
));
export const EyeIcon = icon(16, () => (
  <>
    <path d="M1.85 8C3.1 5.55 5.25 3.9 8 3.9s4.9 1.65 6.15 4.1c-1.25 2.45-3.4 4.1-6.15 4.1S3.1 10.45 1.85 8Z" />
    <circle cx="8" cy="8" r="1.75" />
  </>
));
export const EyeOffIcon = icon(16, () => (
  <>
    <path d="M6.6 4.05A6.2 6.2 0 0 1 8 3.9c2.75 0 4.9 1.65 6.15 4.1a8.6 8.6 0 0 1-1.35 1.95M4.3 5.05A8.2 8.2 0 0 0 1.85 8C3.1 10.45 5.25 12.1 8 12.1c1.15 0 2.2-.3 3.15-.8" />
    <path d="M6.75 6.9a1.75 1.75 0 0 0 2.4 2.4M2.75 2.75l10.5 10.5" />
  </>
));
export const BellOffIcon = icon(16, () => (
  <>
    <path d="M5.1 3.55A3.9 3.9 0 0 1 11.9 6.3v1.6M4 6.3c0 .5.1 1.9-.35 2.7l-.8 1.45c-.2.35.05.8.45.8h7.95" />
    <path d="M6.6 13.5c.35.35.85.55 1.4.55s1.05-.2 1.4-.55M2.75 2.75l10.5 10.5" />
  </>
));
export const FollowIcon = icon(16, () => (
  <>
    <circle cx="6.5" cy="5.25" r="2.6" />
    <path d="M1.9 13.1c.6-1.8 2.4-3 4.6-3 .95 0 1.8.2 2.55.6M12 9.5v4M10 11.5h4" />
  </>
));
export const UnfollowIcon = icon(16, () => (
  <>
    <circle cx="6.5" cy="5.25" r="2.6" />
    <path d="M1.9 13.1c.6-1.8 2.4-3 4.6-3 .95 0 1.8.2 2.55.6M10 11.5h4" />
  </>
));
export const KeyboardIcon = icon(16, () => (
  <>
    <rect x="1.75" y="4" width="12.5" height="8" rx="2" />
    <path d="M4.5 6.75v0M7 6.75v0M9.5 6.75v0M11.5 6.75v0M5.75 9.5h4.5" />
  </>
));
export const SunIcon = icon(16, () => (
  <>
    <circle cx="8" cy="8" r="2.75" />
    <path d="M8 1.75v.75M8 13.5v.75M1.75 8h.75M13.5 8h.75M3.6 3.6l.5.5M11.9 11.9l.5.5M12.4 3.6l-.5.5M4.1 11.9l-.5.5" />
  </>
));
export const MoonIcon = icon(16, () => (
  <path d="M13.25 9.4A5.6 5.6 0 0 1 6.6 2.75a5.6 5.6 0 1 0 6.65 6.65Z" />
));
export const DisplayIcon = icon(16, () => (
  <>
    <rect x="2" y="3" width="12" height="8" rx="1.75" />
    <path d="M6 13.5h4" />
  </>
));
export const SmallPersonIcon = icon(16, () => (
  <>
    <circle cx="8" cy="5.25" r="2.6" />
    <path d="M3.2 13.1C3.8 11.3 5.7 10.1 8 10.1s4.2 1.2 4.8 3" />
  </>
));
/** The repost arrows again, small enough to sit beside a line of text. */
export const SmallRepostIcon = icon(16, () => (
  <>
    <path d="m10.6 2.4 2.2 2.1-2.2 2.1M12.6 4.5H5.6A2.6 2.6 0 0 0 3 7.1v.5" />
    <path d="m5.4 13.6-2.2-2.1 2.2-2.1M3.4 11.5h7a2.6 2.6 0 0 0 2.6-2.6v-.5" />
  </>
));
export const SmallSaveIcon = icon(16, () => (
  <path d="M3.75 4.1c0-.9.7-1.6 1.6-1.6h5.3c.9 0 1.6.7 1.6 1.6v8.6a.55.55 0 0 1-.87.45L8 10.75l-3.38 2.4a.55.55 0 0 1-.87-.45V4.1Z" />
));
export const PinIcon = icon(16, () => (
  <>
    <path d="M6 2.75h4M6.75 2.75v3.4L4.6 8.65a.6.6 0 0 0 .45 1h5.9a.6.6 0 0 0 .45-1L9.25 6.15v-3.4" />
    <path d="M8 9.75v3.75" />
  </>
));
export const SmallTrashIcon = icon(16, () => (
  <>
    <path d="M3 4.5h10M6.25 4.25v-.5c0-.83.67-1.5 1.5-1.5h.5c.83 0 1.5.67 1.5 1.5v.5" />
    <path d="m4.25 4.75.4 7a1.75 1.75 0 0 0 1.75 1.65h3.2a1.75 1.75 0 0 0 1.75-1.65l.4-7" />
  </>
));
export const ListsIcon = icon(16, () => (
  <>
    <path d="M6.25 4h7M6.25 8h7M6.25 12h7" />
    <path d="M3 4v0M3 8v0M3 12v0" strokeWidth={2} />
  </>
));
export const SettingsIcon = icon(16, () => (
  <>
    <path d="M2.5 5h6M12.25 5h1.25M2.5 11h1.25M7.5 11h6" />
    <circle cx="10.4" cy="5" r="1.85" />
    <circle cx="5.6" cy="11" r="1.85" />
  </>
));
export const LogOutIcon = icon(16, () => (
  <>
    <path d="M6.25 2.75h-1.5a2 2 0 0 0-2 2v6.5a2 2 0 0 0 2 2h1.5" />
    <path d="M6.75 8h6.5M10.6 5.25 13.35 8l-2.75 2.75" />
  </>
));

export const BlockIcon = icon(16, () => (
  <>
    <circle cx="8" cy="8" r="5.5" />
    <path d="m4.25 4.25 7.5 7.5" />
  </>
));
export const LockIcon = icon(16, () => (
  <>
    <rect x="3.25" y="7" width="9.5" height="6.5" rx="1.75" />
    <path d="M5.25 6.75V5a2.75 2.75 0 0 1 5.5 0v1.75" />
  </>
));
export const GripIcon = icon(16, () => (
  <g fill="currentColor" stroke="none">
    {[4, 8, 12].flatMap((y) => [
      <circle key={`${y} left`} cx="6" cy={y} r="1.1" />,
      <circle key={`${y} right`} cx="10" cy={y} r="1.1" />,
    ])}
  </g>
));
export const ClockIcon = icon(16, () => (
  <>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M8 5v3.25l2 1.25" />
  </>
));
export const HashIcon = icon(16, () => (
  <path d="M6.6 2.75 5 13.25M11 2.75 9.4 13.25M3.1 5.75h10.4M2.5 10.25h10.4" />
));
export const SmallPlusIcon = icon(16, () => <path d="M8 3.25v9.5M3.25 8h9.5" />);

/* On photos and videos, 20px */
export const CameraIcon = icon(20, () => (
  <>
    <path d="M7.4 4.3c.3-.5.8-.8 1.4-.8h2.4c.6 0 1.1.3 1.4.8l.7 1.2h1.45c1.1 0 2 .9 2 2v6.75c0 1.1-.9 2-2 2H5.25a2 2 0 0 1-2-2V7.5c0-1.1.9-2 2-2H6.7l.7-1.2Z" />
    <circle cx="10" cy="10.75" r="2.75" />
  </>
));
export const StackIcon = icon(20, () => (
  <>
    <rect x="3.5" y="6.5" width="10" height="10" rx="2" />
    <path d="M7 3.75h7.25a2.25 2.25 0 0 1 2.25 2.25v7.25" />
  </>
));
export const PlayIcon = icon(20, () => (
  <path
    d="M6.75 4.6v10.8c0 .75.82 1.2 1.45.8l8.4-5.4a.95.95 0 0 0 0-1.6l-8.4-5.4a.95.95 0 0 0-1.45.8Z"
    fill="currentColor"
    stroke="none"
  />
));
export const PauseIcon = icon(20, () => (
  <path d="M7.25 5v10M12.75 5v10" strokeWidth={2.75} strokeLinecap="round" />
));
const SPEAKER = "M9.5 4.25 6 7.25H3.9a.9.9 0 0 0-.9.9v3.7c0 .5.4.9.9.9H6l3.5 3V4.25Z";
export const SoundIcon = icon(20, () => (
  <>
    <path d={SPEAKER} fill="currentColor" />
    <path d="M12.6 7.6a3.4 3.4 0 0 1 0 4.8M14.9 5.3a6.65 6.65 0 0 1 0 9.4" />
  </>
));
export const MutedIcon = icon(20, () => (
  <>
    <path d={SPEAKER} fill="currentColor" />
    <path d="m12.75 8 4 4M16.75 8l-4 4" />
  </>
));
export const ExpandIcon = icon(20, () => (
  <path d="M11.75 3.75h4.5v4.5M8.25 16.25h-4.5v-4.5M16 4l-4.25 4.25M4 16l4.25-4.25" />
));
export const ShrinkIcon = icon(20, () => (
  <path d="M16.25 8.25h-4.5v-4.5M3.75 11.75h4.5v4.5M12 8l4.25-4.25M8 12l-4.25 4.25" />
));

/* Printed on keys, 12px */
export const KeyUpIcon = icon(12, () => <path d="M6 9.75v-7M3.25 5.25 6 2.5l2.75 2.75" />);
export const KeyDownIcon = icon(12, () => <path d="M6 2.25v7M3.25 6.75 6 9.5l2.75-2.75" />);
export const KeyLeftIcon = icon(12, () => <path d="M9.75 6h-7M5.25 3.25 2.5 6l2.75 2.75" />);
export const KeyRightIcon = icon(12, () => <path d="M2.25 6h7M6.75 3.25 9.5 6 6.75 8.75" />);
export const KeyReturnIcon = icon(12, () => (
  <path d="M10 2.5v2.75c0 .97-.78 1.75-1.75 1.75h-6M4.5 4.5 2 7l2.5 2.5" />
));
