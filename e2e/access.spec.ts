import { readFile } from "node:fs/promises";

import { type Browser, devices, expect, type Page, test } from "@playwright/test";
import type { AxeResults, ElementContext, RunOptions } from "axe-core";

import { open, postsOf, signIn } from "./people.ts";

const axe = await readFile(new URL(import.meta.resolve("axe-core/axe.min.js")), "utf8");
declare const window: {
  axe: { run: (where: ElementContext, options: RunOptions) => Promise<AxeResults> };
};

const EVERYTHING: RunOptions = {
  rules: {
    // Axe leaves it out unless asked. Whoever speaks to their computer presses what they can read.
    "label-content-name-mismatch": { enabled: true },
    // An open menu is at the end of the page, outside of its parts, and has the focus.
    region: { enabled: false },
  },
};
const COLOURS: RunOptions = { runOnly: ["color-contrast"] };

test.describe.configure({ mode: "parallel" });

/** What axe has against the page as it is now, first in the light theme and then in the dark one. */
async function problemsOf(page: Page) {
  await page.evaluate(axe);
  const problems: string[] = [];
  for (const [colorScheme, options] of [
    ["light", EVERYTHING],
    ["dark", COLOURS],
  ] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    const found = await page.evaluate(async (what) => {
      // Half faded in, everything is too pale.
      for (const animation of document.getAnimations())
        if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
      const { violations, incomplete } = await window.axe.run(
        {
          exclude: [
            // Base UI puts these around what is open. They send the focus back as soon as they have it.
            ["[data-base-ui-focus-guard]"],
            // Days that have passed by, out of sight behind a mask.
            [".passing-days > [aria-hidden]"],
          ],
        },
        what,
      );
      // Text in the colour of what is behind it is only something that axe isn't sure of.
      const invisible = incomplete.map(({ id, nodes }) => ({
        id,
        nodes: nodes.filter(({ any }) => any[0]?.data?.messageKey === "equalRatio"),
      }));
      return [...violations, ...invisible].flatMap(({ id, nodes: [first, ...others] }) =>
        first ? `${id}: ${first.html} ${first.failureSummary} (and ${others.length} more)` : [],
      );
    }, options);
    problems.push(...found.map((words) => `${colorScheme}, ${words}`));
  }
  return problems;
}

for (const [device, settings] of [
  ["a computer", {}],
  ["a phone", devices["Pixel 7"]],
] as const) {
  const start = async (browser: Browser, baseURL: string | undefined) => {
    const context = await browser.newContext({ ...settings, baseURL, reducedMotion: "reduce" });
    const page = await context.newPage();
    const found: [what: string, problems: string[]][] = [];
    const look = async (what: string) => {
      const problems = await problemsOf(page);
      if (problems.length > 0) found.push([what, problems]);
    };
    return { context, page, found, look };
  };

  test(`everyone can read and use the pages on ${device}`, async ({ browser, baseURL }) => {
    test.setTimeout(90_000);
    const { context, page, found, look } = await start(browser, baseURL);
    await open(page, "/");
    await look("the welcome page");
    await open(page, "/sign-in");
    await look("signing in");

    await signIn(context, "remy");
    await open(page, "/kofimensah");
    const post = await postsOf(page).first().getAttribute("data-post");
    for (const address of [
      "/",
      "/kofimensah",
      `/kofimensah/post/${post}`,
      "/search?q=bread",
      "/notifications",
      "/scheduled",
      "/lists",
      "/settings",
      "/about",
    ]) {
      await open(page, address);
      await look(address);
    }
    expect(found).toEqual([]);
    await context.close();
  });

  test(`everyone can read and use what opens on ${device}`, async ({ browser, baseURL }) => {
    test.setTimeout(90_000);
    const { context, page, found, look } = await start(browser, baseURL);
    await signIn(context, "remy");
    const press = (name: string | RegExp) =>
      page.getByRole("button", { name }).filter({ visible: true }).first().click();
    const dialog = page.getByRole("dialog").last();
    await open(page, "/kofimensah");
    const post = await postsOf(page).first().getAttribute("data-post");
    await open(page, `/kofimensah/post/${post}`);
    await press("More");
    await look("the menu of a post");
    await page.getByRole("menuitem", { name: "Report" }).click();
    await expect(dialog).toBeVisible();
    await look("reporting");

    await open(page, "/danoye/media");
    await press(/^Open photo/);
    await expect(dialog).toBeVisible();
    await look("a photo");

    await open(page, "/scheduled");
    await press("New post");
    await expect(dialog).toBeVisible();
    await look("the composer");
    await press(/Change the date/);
    await expect(page.getByLabel("When it goes out").first()).toBeVisible();
    await look("choosing a date");

    await open(page, "/lists");
    await press("New list");
    await expect(dialog).toBeVisible();
    await look("a new list");

    expect(found).toEqual([]);
    await context.close();
  });
}
