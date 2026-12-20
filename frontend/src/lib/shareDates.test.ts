import assert from "node:assert/strict";
import test from "node:test";
import { previewDateRange } from "./shareDates.ts";

test("same month collapses to one range", () => {
  assert.equal(previewDateRange("2027-03-12", "2027-03-18"), "12–18 Mar 2027");
});

test("different months keep both months", () => {
  assert.equal(previewDateRange("2027-03-12", "2027-04-02"), "12 Mar – 2 Apr 2027");
});

test("single day, missing end, or same start and end gives one date", () => {
  assert.equal(previewDateRange("2027-03-12", null), "12 Mar 2027");
  assert.equal(previewDateRange("2027-03-12", "2027-03-12"), "12 Mar 2027");
});

test("missing or invalid start gives an empty string", () => {
  assert.equal(previewDateRange(null, "2027-03-12"), "");
  assert.equal(previewDateRange("not-a-date", null), "");
});
