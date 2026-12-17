import { expect, type Page } from "@playwright/test";
import type { TestUser } from "./config";

/** Skip the first-visit intro and make window.print a no-op the test can count. */
export async function prepare(page: Page) {
  await page.addInitScript(() => {
    window.sessionStorage.setItem("voyage-intro-seen", "true");
    (window as unknown as { __printed: number }).__printed = 0;
    window.print = () => { (window as unknown as { __printed: number }).__printed += 1; };
  });
  page.on("dialog", (dialog) => void dialog.accept());
}

/** Collects uncaught page errors so a test can assert there were none. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
  return errors;
}

/** Sign in through the real modal, like a person would. */
export async function signIn(page: Page, user: TestUser) {
  await page.goto("/");
  const header = page.locator("header");
  if (await header.getByRole("link", { name: "My Account" }).isVisible().catch(() => false)) return;
  await header.getByRole("button", { name: /sign in/i }).first().click();
  const form = page.locator("form").filter({ has: page.locator('input[type="email"]') });
  await form.locator('input[type="email"]').fill(user.email);
  await form.locator('input[autocomplete="current-password"]').fill(user.password);
  await form.locator('button[type="submit"]').click();
  await expect(header.getByRole("link", { name: "My Account" })).toBeVisible({ timeout: 20_000 });
}

export const PLAN_BOX = 'input[aria-label="Describe the trip you want to plan"]';

/** Fills travellers and budget if the planner asks for them, then continues. */
export async function answerDetailsIfAsked(page: Page) {
  const button = page.getByRole("button", { name: "Continue planning →" });
  if (!(await button.isVisible({ timeout: 3_000 }).catch(() => false))) return;
  const travellers = page.locator("select").filter({ hasText: "To confirm" }).first();
  if (await travellers.isVisible().catch(() => false)) await travellers.selectOption({ label: "2 travellers" });
  const budget = page.getByPlaceholder("Total for everyone, e.g. 200000");
  if (!(await budget.inputValue())) await budget.fill("60000");
  await button.click();
}

/** Waits until every day of the plan has arrived. */
export async function waitForPlan(page: Page, days: number, timeout: number) {
  await page.waitForFunction(
    (n) => document.querySelectorAll("[class*=dayCard]").length === n && !document.querySelector("[class*=loadingCard]"),
    days,
    { timeout },
  );
}
