import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMoney, hasBudget, plural } from "./format.ts";

test("numeric costs become formatted money", () => {
  assert.equal(formatMoney("50000", "INR"), "₹50,000");
  assert.equal(formatMoney("1,500 INR", "INR"), "₹1,500");
  assert.equal(formatMoney("₹30000-40000", "INR"), "₹30,000–₹40,000");
  assert.equal(formatMoney("1200", "USD"), "$1,200");
  assert.equal(formatMoney("120000", "USD"), "$120,000");
  assert.equal(formatMoney("120000", "INR"), "₹1,20,000");
  assert.equal(formatMoney("0", "INR"), "Free");
});

test("non-numeric text is left as written", () => {
  assert.equal(formatMoney("Varies by season", "INR"), "Varies by season");
  assert.equal(formatMoney("", "INR"), "");
});

test("budget presence and plurals", () => {
  assert.equal(hasBudget("To confirm"), false);
  assert.equal(hasBudget("abc"), false);
  assert.equal(hasBudget("60,000"), true);
  assert.equal(plural(1, "stop"), "1 stop");
  assert.equal(plural(3, "day"), "3 days");
});
