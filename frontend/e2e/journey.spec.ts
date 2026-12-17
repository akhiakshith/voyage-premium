// The main journey, as one person and then as a stranger:
// plan → edit a day → save → open the trip → calendar → PDF → share → stranger opens
// the link → another account can't see the trip → stop sharing → delete.
import { expect, test, type Browser } from "@playwright/test";
import { REAL_AI } from "./config";
import { PLAN_BOX, answerDetailsIfAsked, prepare, signIn, waitForPlan, watchErrors } from "./helpers";
import { passwordToken, readState, trackTrip, voyageApi } from "./supabase";

test.describe.configure({ mode: "serial" });

let tripId = "";
let tripTitle = "";
let shareLink = "";
let sharingReady = true;

async function anonymousPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await prepare(page);
  return { context, page };
}

test("plan a trip, change one day, save it to Trips", async ({ page }) => {
  const [owner] = readState().users;
  await prepare(page);
  const errors = watchErrors(page);
  await signIn(page, owner);

  await page.goto("/plan");
  await page.locator(PLAN_BOX).fill("Plan a 3-day trip to Kyoto for 2 people under 60000 rupees");
  await page.getByRole("button", { name: "Discover destinations" }).click();
  await answerDetailsIfAsked(page);
  await waitForPlan(page, 3, REAL_AI ? 8 * 60_000 : 90_000);
  await expect(page.getByLabel("Itemised budget")).toBeVisible();

  // Change Day 2 only.
  const titlesBefore = await page.locator("[class*=dayTitle] strong").allInnerTexts();
  await page.locator("[class*=dayToggle]").nth(1).click();
  await page.getByLabel("What should change on Day 2").fill("slower pace, more food");
  await page.getByRole("button", { name: "Regenerate Day 2" }).click();
  await expect(page.locator("[class*=summaryNote]")).toContainText("Updated Day 2", { timeout: REAL_AI ? 4 * 60_000 : 60_000 });
  const titlesAfter = await page.locator("[class*=dayTitle] strong").allInnerTexts();
  expect(titlesAfter[0], "Day 1 must not change").toBe(titlesBefore[0]);
  expect(titlesAfter[2], "Day 3 must not change").toBe(titlesBefore[2]);

  // Save to the account.
  await page.getByRole("button", { name: /^Save to Trips/ }).last().click();
  await expect(page.getByRole("button", { name: /Saved to Trips/ }).last()).toBeVisible({ timeout: 30_000 });
  const saved = await page.evaluate(() => {
    const plans = JSON.parse(localStorage.getItem("voyage-plans-v1") || "[]");
    const active = localStorage.getItem("voyage-active-plan");
    const plan = plans.find((p: { id: string }) => p.id === active);
    return { tripId: plan?.tripId as string | undefined, title: plan?.trip?.title as string | undefined };
  });
  expect(saved.tripId, "the saved plan remembers its trip id").toBeTruthy();
  tripId = saved.tripId!;
  tripTitle = saved.title!;
  trackTrip(owner.email, tripId);
  expect(errors).toEqual([]);
});

test("open the saved trip, download the calendar, print the PDF", async ({ page }) => {
  test.skip(!tripId, "needs the saved trip from the previous test");
  const [owner] = readState().users;
  await prepare(page);
  const errors = watchErrors(page);
  await signIn(page, owner);

  await page.goto("/trips");
  await expect(page.getByRole("link", { name: `Open ${tripTitle}` }).first()).toBeVisible();

  await page.goto(`/trips/${tripId}`);
  await expect(page.locator("h1")).toHaveText(tripTitle);
  await expect(page.getByText("ITEMISED BUDGET")).toBeVisible();

  // Calendar: the saved trip has no dates, so it asks for one.
  await page.getByRole("button", { name: "Add to calendar" }).click();
  await page.locator('input[type="date"]').fill("2027-11-15");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.ics$/);
  const ics = await (await download.createReadStream())!.toArray().then((chunks) => Buffer.concat(chunks).toString("utf8"));
  expect(ics).toContain("BEGIN:VCALENDAR");
  expect(ics).toContain("DTSTART;VALUE=DATE:20271115");
  expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBeGreaterThanOrEqual(6);

  // PDF: the print page renders every day and opens the print dialog.
  const [printPage] = await Promise.all([page.context().waitForEvent("page"), page.getByRole("link", { name: "Save as PDF" }).click()]);
  await prepare(printPage);
  await printPage.reload();
  await expect(printPage.locator("h1")).toHaveText(tripTitle);
  await expect(printPage.locator("section h2")).toHaveCount(4); // 3 days + "Good to know"
  await expect.poll(() => printPage.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("share the trip; a stranger can view it; another account can't touch it", async ({ page, browser }) => {
  test.skip(!tripId, "needs the saved trip");
  const [owner, other] = readState().users;
  await prepare(page);
  await signIn(page, owner);
  await page.goto(`/trips/${tripId}`);
  await page.getByRole("button", { name: "Create share link" }).click();

  const alert = page.locator('[role="alert"]').filter({ hasText: /migration/ });
  const linkBox = page.locator("input[readonly]");
  await expect(alert.or(linkBox)).toBeVisible({ timeout: 15_000 });
  if (await alert.isVisible()) {
    sharingReady = false;
    test.skip(true, "Share links need migration 202612170001 applied to Supabase first.");
  }
  shareLink = await linkBox.inputValue();
  expect(shareLink).toMatch(/\/share\/[A-Za-z0-9_-]{22,}$/);

  // A stranger, signed out.
  const stranger = await anonymousPage(browser);
  const strangerErrors = watchErrors(stranger.page);
  await stranger.page.goto(shareLink);
  await expect(stranger.page.locator("h1")).toHaveText(tripTitle);
  await expect(stranger.page.getByText("SHARED TRIP · VIEW ONLY")).toBeVisible();
  await expect(stranger.page.getByRole("button", { name: "Create share link" })).toHaveCount(0);
  expect(strangerErrors).toEqual([]);
  await stranger.context.close();

  // The public endpoint gives the plan only, not account details or the prompt.
  const token = shareLink.split("/share/")[1];
  const shared = await voyageApi(null, "GET", `/shared/${token}`);
  expect(shared.status).toBe(200);
  expect(Object.keys(shared.json.trip)).not.toContain("user_id");
  expect(Object.keys(shared.json.trip.itinerary)).not.toContain("messages");

  // Another account can't read, share or delete the trip.
  if (other) {
    const otherToken = await passwordToken(other);
    expect((await voyageApi(otherToken, "GET", `/trips/${tripId}`)).status).toBeGreaterThanOrEqual(400);
    expect((await voyageApi(otherToken, "POST", `/trips/${tripId}/share`)).status).toBeGreaterThanOrEqual(400);
    expect((await voyageApi(otherToken, "DELETE", `/trips/${tripId}`)).status).not.toBe(204);
    const list = await voyageApi(otherToken, "GET", "/trips");
    expect(JSON.stringify(list.json)).not.toContain(tripId);
    const ownerCheck = await voyageApi(await passwordToken(owner), "GET", `/trips/${tripId}`);
    expect(ownerCheck.status, "the trip survived the other account's delete attempt").toBe(200);
  }
});

test("stop sharing kills the link", async ({ page, browser }) => {
  test.skip(!tripId || !sharingReady || !shareLink, "needs an active share link");
  const [owner] = readState().users;
  await prepare(page);
  await signIn(page, owner);
  await page.goto(`/trips/${tripId}`);
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByText("Sharing stopped")).toBeVisible();

  const stranger = await anonymousPage(browser);
  await stranger.page.goto(shareLink);
  await expect(stranger.page.getByRole("alert").filter({ hasText: /no longer shared|not valid/ })).toBeVisible();
  await stranger.context.close();
});

test("delete the trip", async ({ page }) => {
  test.skip(!tripId, "needs the saved trip");
  const [owner] = readState().users;
  await prepare(page);
  await signIn(page, owner);
  await page.goto("/trips");
  const card = page.locator("article").filter({ has: page.getByRole("link", { name: `Open ${tripTitle}` }) }).first();
  await card.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("link", { name: `Open ${tripTitle}` })).toHaveCount(0, { timeout: 15_000 });
  const gone = await voyageApi(await passwordToken(owner), "GET", `/trips/${tripId}`);
  expect(gone.status).toBe(404);
});
