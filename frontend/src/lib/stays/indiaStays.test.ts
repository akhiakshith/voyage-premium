import test from "node:test";
import assert from "node:assert/strict";
import { indiaStays, matchesVerifiedSearch } from "./indiaStays.ts";

test("every verified stay has an official https website and unique id", () => {
  const ids = new Set(indiaStays.map((s) => s.id));
  assert.equal(ids.size, indiaStays.length);
  for (const s of indiaStays) {
    assert.ok(s.website.startsWith("https://"), s.name);
    assert.ok(s.image.startsWith("https://images.unsplash.com/"), s.name);
    assert.match(s.verifiedOn, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test("search matches name, place and tag", () => {
  const jaisalmer = indiaStays.filter((s) => matchesVerifiedSearch(s, "jaisalmer"));
  assert.equal(jaisalmer.length, 1);
  assert.equal(indiaStays.filter((s) => matchesVerifiedSearch(s, "")).length, indiaStays.length);
});
