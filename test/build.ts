import { globSync, statSync } from "node:fs";

/** Fails without a build of the code as it is now. Some tests start it, and would try something else. */
export function requireBuild() {
  const built = statSync(".output/nitro.json", { throwIfNoEntry: false })?.mtimeMs;
  if (!built) throw new Error("Run `vp build` first: this test needs the built server.");
  const newer = globSync(["src/**/*.*", "public/*", "vite.config.ts", "pnpm-lock.yaml"]).find(
    (file) => !file.includes(".test.") && statSync(file).mtimeMs > built,
  );
  if (newer) throw new Error(`Run \`vp build\` first: ${newer} has changed since the last one.`);
}
