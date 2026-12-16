import { test } from "node:test";
import assert from "node:assert/strict";
import { computeBudget } from "./budget.ts";

const days = [
  { stayCost: "12000", transportCost: "800", activities: [{ estimatedCost: "1500" }, { estimatedCost: "₹2,000" }, "Free time"] },
  { stayCost: "0", transportCost: "1,200", activities: [{ estimatedCost: "0" }, { estimatedCost: "3000" }] },
];

test("adds stays, activities, transport and a 10% buffer", () => {
  const b = computeBudget(days, "40000");
  assert.deepEqual([b.stays, b.activities, b.transport], [12000, 6500, 2000]);
  assert.equal(b.buffer, 2050);
  assert.equal(b.total, 22550);
  assert.equal(b.difference, 17450);
  assert.equal(b.status, "within");
  assert.equal(b.itemised, true);
});

test("flags over and tight budgets, and unknown without a budget", () => {
  assert.equal(computeBudget(days, "20000").status, "over");
  assert.equal(computeBudget(days, "24000").status, "tight");
  assert.equal(computeBudget(days, "To confirm").status, "unknown");
  assert.equal(computeBudget([{ activities: [{ estimatedCost: "500" }] }], "1000").itemised, false);
});
