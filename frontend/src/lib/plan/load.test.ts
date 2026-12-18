import { test } from "node:test";
import assert from "node:assert/strict";
import { dayLoad } from "./load.ts";

test("a compact day has no warning and a small distance", () => {
  const load = dayLoad([{ lat: 26.9855, lng: 75.8513 }, { lat: 26.9239, lng: 75.8267 }, { lat: 26.9258, lng: 75.8237 }]);
  assert.equal(load.warning, "");
  assert.ok(load.km > 5 && load.km < 12, `km was ${load.km}`);
});

test("stops hundreds of kilometres apart are flagged", () => {
  const load = dayLoad([{ lat: 26.9124, lng: 75.7873 }, { lat: 28.6139, lng: 77.209 }]); // Jaipur to Delhi
  assert.ok(load.km > 200);
  assert.match(load.warning, /hours of travel/);
});

test("too many activities are flagged even without coordinates", () => {
  const load = dayLoad(Array.from({ length: 8 }, () => ({})));
  assert.equal(load.mappedStops, 0);
  assert.match(load.warning, /8 activities/);
});

test("plain-text activities and missing coordinates are ignored safely", () => {
  const load = dayLoad(["Walk the old city", { lat: null, lng: null }, { lat: 0, lng: 0 }]);
  assert.equal(load.stops, 3);
  assert.equal(load.km, 0);
});
