import assert from "node:assert/strict";
import test from "node:test";
import { MAX_CHANGE_CHARS, MAX_COMPOSED_CHARS, composeFixedPoints, dataUrlBytes, type DocumentResult } from "./documents.ts";

const result: DocumentResult = {
  summary: "Flight and hotel",
  destination: "Goa",
  startDate: "2027-03-12",
  endDate: "2027-03-18",
  items: [
    { kind: "flight", title: "Flight Delhi to Goa", when: "12 Mar 06:40", details: "Terminal 3" },
    { kind: "hotel", title: "Hotel in Calangute", when: "12 to 18 Mar", details: "" },
    { kind: "event", title: "Dinner cruise", when: "", details: "" },
  ],
  notes: ["Check-in after 2 pm"],
};

test("only ticked items are used, in order, with destination, dates and notes", () => {
  const text = composeFixedPoints(result, new Set([0, 2]));
  assert.match(text, /trip to Goa/);
  assert.match(text, /1\) Flight Delhi to Goa \(12 Mar 06:40\): Terminal 3/);
  assert.match(text, /2\) Dinner cruise/);
  assert.doesNotMatch(text, /Calangute/);
  assert.match(text, /12 Mar 2027 to 18 Mar 2027/);
  assert.match(text, /Check-in after 2 pm/);
});

test("nothing ticked gives an empty message", () => {
  assert.equal(composeFixedPoints(result, new Set()), "");
});

test("a missing destination or dates is left out cleanly", () => {
  const text = composeFixedPoints({ ...result, destination: "", startDate: "", endDate: "", notes: [] }, new Set([0]));
  assert.match(text, /^Plan my trip around/);
  assert.doesNotMatch(text, /Dates:|Also:/);
  assert.ok(!text.includes("\n"));
});

test("long lists are trimmed by whole lines to fit", () => {
  const many: DocumentResult = {
    ...result,
    items: Array.from({ length: 20 }, (_, i) => ({ kind: "event", title: `Event number ${i}`, when: "some day", details: "x".repeat(200) })),
  };
  const text = composeFixedPoints(many, new Set(many.items.map((_, i) => i)));
  assert.ok(text.length <= MAX_COMPOSED_CHARS);
  assert.ok(!text.includes("\n"));
  assert.match(text, /1\) Event number 0/);
});

test("data url size is estimated from base64 length", () => {
  assert.equal(dataUrlBytes("data:image/png;base64," + "A".repeat(400)), 300);
});

test("change mode asks to change the plan and stays under the shorter limit", () => {
  const many: DocumentResult = {
    ...result,
    items: Array.from({ length: 12 }, (_, i) => ({ kind: "event", title: `Event ${i}`, when: "some day", details: "y".repeat(150) })),
  };
  const text = composeFixedPoints(many, new Set(many.items.map((_, i) => i)), "change");
  assert.match(text, /^Change my plan to Goa to fit/);
  assert.ok(text.length <= MAX_CHANGE_CHARS);
});
