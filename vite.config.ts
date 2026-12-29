import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite-plus";

/**
 * Folders of src in the order they build on each other. Each may import the ones before it. The
 * server knows only `shared`, and `shared` nothing at all, because a phone app will use it too.
 */
const LAYERS = ["shared", "lib", "state", "ui", "features", "shell", "routes"];

function cannotImport(folder: string, group: string[]) {
  const message = `See LAYERS in vite.config.ts for what src/${folder} may import.`;
  const rule: ["error", object] = ["error", { patterns: [{ group, message }] }];
  return { files: [`src/${folder}/**`], rules: { "eslint/no-restricted-imports": rule } };
}
const folders = (names: string[]) => names.map((name) => `#/${name}/**`);

/** Fails when the React Compiler can't take a component, which it would otherwise pass over silently. */
const compiled = react({ compiler: { panicThreshold: "all_errors" } });

export default defineConfig({
  // Tailscale, for trying it on a phone. Vite turns away every other name but localhost.
  server: { port: 3000, allowedHosts: [".ts.net"] },
  resolve: { tsconfigPaths: true },
  environments: {
    client: {
      build: {
        // The licences of what is in the scripts ask that their text goes along. It is at /licenses.txt.
        license: { fileName: "licenses.txt" },
        rolldownOptions: {
          // One file for each layer of the site, or there would be a hundred tiny ones: React, what else
          // starts any page, what is around it, and a feed. None of them holds what only opens later,
          // like menus. As one file, the first two would take turns with the photos on a slow connection.
          output: {
            codeSplitting: {
              groups: [
                { name: "react", test: /node_modules\/react-dom\// },
                { name: "start", tags: ["$initial"] },
                { name: "frame", test: /src\/shell\/frame\.tsx$/ },
                { name: "feed", test: /src\/features\/(home\/home|people\/profile-feed)\.tsx$/ },
              ],
            },
          },
        },
      },
    },
  },
  // Only imported once someone adds a video. Finding it then would reload the page in their hands.
  optimizeDeps: { include: ["mediabunny"] },
  // Nitro would start the whole server inside every test run.
  plugins: process.env.VITEST
    ? [compiled]
    : [
        nitro({
          serverEntry: "./src/server/nitro.ts",
          compressPublicAssets: true,
          sourcemap: true,
        }),
        tanstackStart(),
        compiled,
        tailwindcss(),
      ],

  // What an operator runs beside the site, as whole files: an image needs no packages for them.
  pack: {
    entry: ["scripts/{migrate,moderate,check}.ts"],
    deps: { alwaysBundle: [/./] },
    dts: false,
    checks: { moduleLevelDirective: false }, // "use client" means nothing here.
  },

  test: {
    include: ["{src,test}/**/*.test.{ts,tsx}"],
    globalSetup: ["./test/global-setup.ts"],
    silent: "passed-only",
    // Many tests make hundreds of requests, and a busy machine takes its time.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },

  fmt: {
    ignorePatterns: ["**/*.gen.ts", "pnpm-lock.yaml"],
    sortImports: true,
    sortTailwindcss: { stylesheet: "./src/styles.css", functions: ["cn"] },
  },

  lint: {
    ignorePatterns: ["**/*.gen.ts", ".output/**"],
    plugins: ["react", "typescript", "unicorn", "oxc", "import", "jsx-a11y", "promise", "vitest"],
    options: { typeAware: true, typeCheck: true },
    categories: { correctness: "error", suspicious: "error", perf: "error" },
    rules: {
      "react/react-in-jsx-scope": "off", // The new JSX transform needs no import.
      "react/jsx-no-constructed-context-values": "off", // The React Compiler keeps them.
      "import/no-unassigned-import": "off", // CSS imports.
      "import/no-named-as-default-member": "off", // pg.Pool is how pg documents it.
      "import/default": "off", // TypeScript knows, also of what ends in "?assets=client".
      "eslint/no-underscore-dangle": ["error", { allow: ["_default"] }], // What zod/mini calls it.
      "eslint/no-await-in-loop": "off", // Batches and migrations are sequential on purpose.
      "eslint/no-unmodified-loop-condition": "off", // Does not see changes made by closures.
      "unicorn/consistent-function-scoping": "off",
      "typescript/consistent-return": "off", // Effects only sometimes need cleaning up.
      "promise/valid-params": "off", // Takes the `catch` of zod for one of a promise.
      "jsx-a11y/no-autofocus": "off", // Used only in things the reader just opened.
      // Rows, menus and the calendar are ARIA widgets. Their keys are handled one level up.
      "jsx-a11y/prefer-tag-over-role": "off",
      "jsx-a11y/click-events-have-key-events": "off",
      "jsx-a11y/no-static-element-interactions": "off",
      "jsx-a11y/no-noninteractive-element-interactions": "off",
      "jsx-a11y/no-noninteractive-tabindex": "off",
      "import/no-cycle": "error",
      "typescript/no-misused-promises": "error",
      "typescript/switch-exhaustiveness-check": "error",
      "typescript/consistent-type-imports": "error",
    },
    overrides: [
      cannotImport("shared", ["#/**", "react", "react-dom", "@tanstack/**", "node:*"]),
      ...LAYERS.slice(1, -1).map((folder) =>
        cannotImport(folder, folders([...LAYERS.slice(LAYERS.indexOf(folder) + 1), "server"])),
      ),
      cannotImport("server", folders(LAYERS.slice(1))),
    ],
  },
});
