import { cn } from "#/lib/cn.ts";

const J = "M4.85 6v11.2c0 2.1-1.1 3.2-3 3.2h-.7";

/**
 * The name, drawn from a few shared shapes instead of set in the interface font. The j and the y
 * end in the same hook.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 86 22"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.3}
      className={cn("shrink-0", className)}
    >
      <circle cx="4.85" cy="2.1" r="1.6" fill="currentColor" stroke="none" />
      <path d={J} />
      <path d="M8.65 11.05h7.5c0-2.36-1.5-3.9-3.75-3.9s-3.75 1.54-3.75 3.85 1.5 3.85 3.75 3.85c1.95 0 3-.69 3.53-1.85" />
      <path d="M24.75 8.75c-.46-1.05-1.35-1.6-2.5-1.6-1.6 0-2.45.75-2.45 1.8 0 1.3 1.1 1.7 2.45 2 1.5.33 2.65.75 2.65 2.1 0 1.15-.95 1.8-2.65 1.8-1.4 0-2.35-.55-2.75-1.7" />
      <path d="M29.4 3.1v9.8c0 1.3.65 1.95 1.95 1.95h1.05M26.9 7.03h5.5" />
      <path d="M34.6 11.05h7.5c0-2.36-1.5-3.9-3.75-3.9S34.6 8.69 34.6 11s1.5 3.85 3.75 3.85c1.95 0 3-.69 3.52-1.85" />
      <path d="M46.55 16V6M46.55 11c0-2.4 1.2-3.85 3.2-3.85h.7" />
      <path d="M59.9 11c0-2.31-1.5-3.85-3.75-3.85S52.4 8.69 52.4 11s1.5 3.85 3.75 3.85S59.9 13.31 59.9 11ZM59.9 1v15" />
      <path d="M72 11c0-2.31-1.5-3.85-3.75-3.85S64.5 8.69 64.5 11s1.5 3.85 3.75 3.85S72 13.31 72 11ZM72 6v10" />
      <path d="M76.6 6v5.4c0 2.4 1.3 3.45 3.55 3.45s3.95-1.05 3.95-3.45" />
      <path d="M84.1 6v11.2c0 2.1-1.1 3.2-3 3.2h-.7" />
    </svg>
  );
}

/** The j of the word, at the same weight, for where the word doesn't fit. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      width={6}
      height={23}
      viewBox="0.96 0 5.74 22"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.3}
      className={cn("shrink-0", className)}
    >
      <circle cx="4.85" cy="2.1" r="1.6" fill="currentColor" stroke="none" />
      <path d={J} />
    </svg>
  );
}
