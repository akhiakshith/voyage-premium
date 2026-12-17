// Sign in, wrong password, sign out, and (opt-in) sign up.
import { expect, test } from "@playwright/test";
import { SERVICE_ROLE_KEY, setting } from "./config";
import { prepare, signIn, watchErrors } from "./helpers";
import { readState } from "./supabase";

test.describe("sign in and out", () => {
  test("a confirmed user can sign in and sign out", async ({ page }) => {
    const [user] = readState().users;
    await prepare(page);
    const errors = watchErrors(page);
    await signIn(page, user);
    await page.goto("/profile");
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page.locator("header").getByRole("button", { name: /sign in/i }).first()).toBeVisible({ timeout: 15_000 });
    // Account data is gone after signing out.
    await page.goto("/trips");
    await expect(page.getByRole("button", { name: "Sign in" }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a wrong password shows a clear message and stays signed out", async ({ page }) => {
    const [user] = readState().users;
    await prepare(page);
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: /sign in/i }).first().click();
    const form = page.locator("form").filter({ has: page.locator('input[type="email"]') });
    await form.locator('input[type="email"]').fill(user.email);
    await form.locator('input[autocomplete="current-password"]').fill("definitely-not-the-password");
    await form.locator('button[type="submit"]').click();
    const feedback = page.locator('[aria-label="VOYAGE authentication"] [role="status"]');
    await expect(feedback).toBeVisible();
    await expect(feedback).not.toHaveText("");
    await expect(page.locator("header").getByRole("link", { name: "My Account" })).toHaveCount(0);
  });

  test("sign up creates an account", async ({ page }) => {
    // Supabase sends a real confirmation email on sign-up, so this runs only when
    // you choose an address: E2E_SIGNUP_EMAIL=you+voyage@gmail.com in e2e/.env.e2e.
    // With the service role key the account is deleted afterwards.
    const base = setting("E2E_SIGNUP_EMAIL");
    test.skip(!base, "Set E2E_SIGNUP_EMAIL in e2e/.env.e2e to test sign-up (it sends one real email).");
    const [local, domain] = base.split("@");
    const email = SERVICE_ROLE_KEY ? `voyage-e2e-signup-${Date.now()}@${domain}` : `${local}+voyage${Date.now()}@${domain}`;
    await prepare(page);
    await page.goto("/login");
    await page.getByRole("tab", { name: "Sign Up" }).click();
    const form = page.locator("form").filter({ has: page.locator('input[type="email"]') });
    const name = form.getByPlaceholder("Your full name");
    if (await name.isVisible().catch(() => false)) await name.fill("VOYAGE Test");
    await form.locator('input[type="email"]').fill(email);
    await form.locator('input[autocomplete="new-password"]').fill(`Voyage-${Date.now()}!a`);
    await form.locator('button[type="submit"]').click();
    // Either straight in (confirmations off) or asked to confirm by email (confirmations on).
    const created = page.getByText("Your account has been created");
    const signedIn = page.locator("header").getByRole("link", { name: "My Account" });
    await expect(created.or(signedIn)).toBeVisible({ timeout: 20_000 });
  });
});
