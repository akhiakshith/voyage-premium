import { test } from "node:test";
import assert from "node:assert/strict";
import { daysLabel, escapeHtml, hasNamedDestination, inclusiveDays, isValidCoordinate } from "./intent.ts";

test("named destinations go straight to itinerary planning", () => {
  for (const text of [
    "Plan a 5-day trip to Kyoto",
    "A relaxed week in Lisbon for two",
    "Plan a 7-day Japan trip",
    "Bali honeymoon under 2 lakh",
    "visiting Hanoi with my parents",
  ]) assert.equal(hasNamedDestination(text), true, text);
});

test("open-ended requests go to destination discovery", () => {
  for (const text of [
    "Snow getaway in December",
    "Island escape for 5 people",
    "somewhere warm to relax",
    "a trip to the mountains",
    "Plan a trip in my budget",
  ]) assert.equal(hasNamedDestination(text), false, text);
});

test("inclusive day count from dates", () => {
  assert.equal(inclusiveDays("2026-12-23", "2027-01-02"), 11);
  assert.equal(inclusiveDays("2026-12-23", "2026-12-23"), 1);
  assert.equal(inclusiveDays("2026-12-23", "2026-12-20"), null);
  assert.equal(inclusiveDays("", "2026-12-20"), null);
  assert.equal(daysLabel(1), "1 day");
});

test("popup text is escaped and coordinates validated", () => {
  assert.equal(escapeHtml('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;");
  assert.equal(isValidCoordinate(35, 135), true);
  assert.equal(isValidCoordinate(null, 135), false);
  assert.equal(isValidCoordinate(95, 0), false);
});
