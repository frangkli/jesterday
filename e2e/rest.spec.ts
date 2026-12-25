import { expect, test } from "@playwright/test";

import { open, signIn } from "./people.ts";

test("after signing out, Back shows nothing of the person who left", async ({ context, page }) => {
  await signIn(context, "frangkli");
  await open(page, "/scheduled");
  await expect(page.getByRole("main").getByRole("article").first()).toBeVisible();
  await page.goto("/about");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fscheduled$/);
});
