import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, bookingSearchUrl, stayBases } from "./links.ts";

test("booking search carries place, dates and party", () => {
  const url = new URL(bookingSearchUrl({ place: "Gion, Kyoto", checkin: "2027-01-05", checkout: "2027-01-07", adults: 4 }));
  assert.equal(url.searchParams.get("ss"), "Gion, Kyoto");
  assert.equal(url.searchParams.get("checkin"), "2027-01-05");
  assert.equal(url.searchParams.get("group_adults"), "4");
  assert.equal(url.searchParams.get("no_rooms"), "2");
  const noDates = new URL(bookingSearchUrl({ place: "Kyoto", adults: 2 }));
  assert.equal(noDates.searchParams.get("checkin"), null);
});

test("stay bases group consecutive nights and skip the departure night", () => {
  const days = [
    { stay: "Ryokan in Gion. Close to the river", location: "Kyoto" },
    { stay: "Ryokan in Gion", location: "Kyoto" },
    { stay: "Hotel near Osaka Namba", location: "Osaka" },
    { stay: "Checkout", location: "Osaka" },
  ];
  const bases = stayBases(days, "2027-01-05");
  assert.equal(bases.length, 2);
  assert.deepEqual([bases[0].nights, bases[0].checkin, bases[0].checkout], [2, "2027-01-05", "2027-01-07"]);
  assert.deepEqual([bases[1].area, bases[1].nights, bases[1].checkin], ["Hotel near Osaka Namba", 1, "2027-01-07"]);
  assert.equal(addDays("bad", 1), "");
});
