// Every page opens without a crash or a server error, signed out and signed in.
import { expect, test } from "@playwright/test";
import { prepare, signIn, watchErrors } from "./helpers";
import { readState } from "./supabase";

const PUBLIC_PAGES = ["/", "/explore", "/stays", "/maps", "/plan", "/trips", "/help", "/privacy", "/terms", "/login"];
const ACCOUNT_PAGES = ["/trips", "/saved", "/wallet", "/notifications", "/settings", "/profile", "/collaborators", "/onboarding"];

test.describe("pages load", () => {
  for (const route of PUBLIC_PAGES) {
    test(`signed out: ${route}`, async ({ page }) => {
      await prepare(page);
      const errors = watchErrors(page);
      const response = await page.goto(route);
      expect(response?.status(), `HTTP status for ${route}`).toBeLessThan(500);
      await expect(page.locator("body")).toBeVisible();
      await page.waitForLoadState("networkidle").catch(() => {});
      expect(errors, `page errors on ${route}`).toEqual([]);
    });
  }

  test("unknown page shows the not-found page", async ({ page }) => {
    await prepare(page);
    const response = await page.goto("/this-page-does-not-exist");
    expect(response?.status()).toBe(404);
  });

  test("signed in: account pages", async ({ page }) => {
    const [user] = readState().users;
    await prepare(page);
    const errors = watchErrors(page);
    await signIn(page, user);
    for (const route of ACCOUNT_PAGES) {
      const response = await page.goto(route);
      expect(response?.status(), `HTTP status for ${route}`).toBeLessThan(500);
      await page.waitForLoadState("networkidle").catch(() => {});
      await expect(page.getByText("Please sign in to access your travel data"), `${route} still asks to sign in`).toHaveCount(0);
    }
    expect(errors, "page errors on account pages").toEqual([]);
  });
});
