import type { CSSProperties } from "react";

import { cn } from "#/lib/cn.ts";

export interface AvatarProps {
  person: { name: string; avatar: string | null };
  size: 20 | 24 | 28 | 32 | 40 | 56 | 80;
  className?: string;
  style?: CSSProperties;
}

export function Avatar({ person: { name, avatar }, size, className, style }: AvatarProps) {
  return (
    <span
      className={cn("photo-edge relative block shrink-0 rounded-full select-none", className)}
      style={{ width: size, height: size, ...style }}
    >
      {avatar ? (
        <img
          src={avatar}
          alt=""
          draggable={false}
          className="size-full rounded-full object-cover dark:brightness-92"
        />
      ) : (
        <span
          aria-hidden
          className="flex size-full items-center justify-center rounded-full bg-share font-medium text-ink-2"
          style={{ fontSize: size * 0.42 }}
        >
          {/* A name can start with an emoji, which is more than one character. */}
          {Array.from(name)[0]?.toUpperCase()}
        </span>
      )}
    </span>
  );
}

/**
 * Takes a round bite out of a photo where another one lies over it. A real gap, not a ring in the
 * page's colour, so it also holds on a hover colour.
 */
export function bite(x: number, y: number, radius: number): CSSProperties {
  return {
    maskImage: `radial-gradient(circle at ${x}px ${y}px, transparent ${radius}px, black ${radius + 0.5}px)`,
  };
}

/** A few people in a row, each a little over the one before. */
export function AvatarStack({ people }: { people: (AvatarProps["person"] & { id: string })[] }) {
  const size = 20;
  const step = 15;
  return (
    <span className="flex">
      {people.map((person, index) => (
        <Avatar
          key={person.id}
          person={person}
          size={size}
          style={{
            marginLeft: index === 0 ? 0 : step - size,
            ...(index < people.length - 1 && bite(step + size / 2, size / 2, size / 2 + 1.5)),
          }}
        />
      ))}
    </span>
  );
}
