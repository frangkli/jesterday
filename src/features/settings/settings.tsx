import { TitleHeader } from "#/shell/page-header.tsx";
import { setTheme, type Theme, useTheme } from "#/state/theme.ts";

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Same as device" },
];

export function Settings() {
  const theme = useTheme();
  return (
    <>
      <TitleHeader title="Settings" />
      <fieldset className="pt-5 max-tablet:px-4">
        <legend className="mb-1 text-14 font-strong">Colours</legend>
        {THEMES.map(({ value, label }) => (
          <label key={value} className="flex h-10 items-center gap-3 text-15 max-tablet:h-11">
            <input
              type="radio"
              name="theme"
              checked={theme === value}
              onChange={() => setTheme(value)}
              className="size-4 accent-ink"
            />
            {label}
          </label>
        ))}
      </fieldset>
    </>
  );
}
