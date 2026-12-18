// Planning guide: the fact strip on a destination page and the month / budget filters on Explore.
import { expect, test } from "@playwright/test";
import { prepare, watchErrors } from "./helpers";

test("destination page shows best months, stay and daily budget", async ({ page }) => {
  await prepare(page);
  const errors = watchErrors(page);
  await page.goto("/explore/jaipur");
  const guide = page.getByLabel("Planning guide");
  await expect(guide).toContainText("Oct–Mar");
  await expect(guide).toContainText("2–3 days");
  await expect(guide).toContainText("₹3k–₹7k");
  expect(errors).toEqual([]);
});

test("Explore filters by month and daily budget", async ({ page }) => {
  await prepare(page);
  await page.goto("/explore");
  await page.getByLabel("Going in").selectOption("7");
  await page.getByLabel("Daily budget per person").selectOption("5000");
  // July and up to ₹5,000: Ladakh and Spiti qualify, Goa (Nov–Feb) and Kyoto do not.
  await expect(page.getByRole("heading", { name: "Ladakh" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Goa" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Kyoto" })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByRole("heading", { name: "Goa" }).first()).toBeVisible();
});
