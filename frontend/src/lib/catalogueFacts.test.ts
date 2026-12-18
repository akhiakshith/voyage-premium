import { test } from "node:test";
import assert from "node:assert/strict";
import { destinations } from "./catalogue.ts";
import { destinationFacts, formatBudget, formatMonths } from "./catalogueFacts.ts";

test("every curated destination has planning facts", () => {
  for (const item of destinations) assert.ok(destinationFacts[item.slug], `missing facts for ${item.slug}`);
  for (const slug of Object.keys(destinationFacts)) assert.ok(destinations.some((d) => d.slug === slug), `unknown slug ${slug}`);
});

test("facts are sane", () => {
  for (const [slug, f] of Object.entries(destinationFacts)) {
    assert.ok(f.months.length > 0 && f.months.every((m) => m >= 1 && m <= 12), `${slug} months`);
    assert.ok(f.budget[0] > 0 && f.budget[0] < f.budget[1], `${slug} budget`);
  }
});

test("month labels join runs and wrap the new year", () => {
  assert.equal(formatMonths([10, 11, 12, 1, 2, 3]), "Oct–Mar");
  assert.equal(formatMonths([4, 5, 6, 9, 10]), "Apr–Jun, Sep–Oct");
  assert.equal(formatMonths([7]), "Jul");
});

test("budget label is compact", () => {
  assert.equal(formatBudget([3000, 7000]), "₹3k–₹7k");
  assert.equal(formatBudget([800, 1500]), "₹800–₹1.5k");
});
