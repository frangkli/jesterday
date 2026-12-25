import { cn } from "#/lib/cn.ts";
import { setTheme, type Theme, useTheme } from "#/state/theme.ts";

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Same as device" },
];

/** Each choice is a small drawing of the feed in its own colours. */
export function Appearance() {
  const theme = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Appearance"
      className="grid max-w-110 grid-cols-3 gap-3 pt-1"
    >
      {THEMES.map(({ value, label }) => (
        <label key={value} className="group/theme text-14 text-ink-2 has-checked:text-ink">
          <input
            type="radio"
            name="theme"
            checked={theme === value}
            onChange={() => setTheme(value)}
            className="peer sr-only"
          />
          {/* The line lies over the drawing. Around it, white would shine through between the two. */}
          <span className="relative block h-26 overflow-hidden rounded-xl forced-color-adjust-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-focus after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_var(--ring-strong)] peer-checked:after:shadow-[inset_0_0_0_2px_var(--ink)] max-tablet:h-21 forced-colors:peer-checked:outline-2 forced-colors:peer-checked:outline-[Highlight]">
            {value === "system" ? (
              <>
                {/* Each only draws its half, or one would shine through along the edge of the other. */}
                <Drawing theme="light" className="[clip-path:inset(0_50%_0_0)]" />
                <Drawing theme="dark" className="[clip-path:inset(0_0_0_50%)]" />
              </>
            ) : (
              <Drawing theme={value} />
            )}
          </span>
          <span className="mt-2 block text-center select-none group-has-checked/theme:font-medium">
            {label}
          </span>
        </label>
      ))}
    </div>
  );
}

const LINES = [
  ["52%", "88%"],
  ["38%", "70%"],
  ["46%", "80%"],
];

const Drawing = ({ theme, className }: { theme: "light" | "dark"; className?: string }) => (
  <span
    aria-hidden
    data-theme={theme}
    className={cn("absolute inset-0 flex flex-col gap-3 bg-page px-[12%] pt-[12%]", className)}
  >
    {LINES.map(([name, words]) => (
      <span key={name} className="flex gap-2">
        <span className="size-3.5 shrink-0 rounded-full bg-share-mine" />
        <span className="flex grow flex-col gap-1.5 pt-0.5">
          <span className="h-1 rounded-full bg-ink-2" style={{ width: name }} />
          <span className="h-1 rounded-full bg-share-mine" style={{ width: words }} />
        </span>
      </span>
    ))}
  </span>
);
