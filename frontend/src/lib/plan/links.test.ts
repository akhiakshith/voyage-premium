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

test("skyscanner flight link uses lower-case codes, yymmdd and party size", async () => {
  const { skyscannerFlightsUrl, googleFlightsUrl, rome2rioUrl } = await import("./links.ts");
  const url = new URL(skyscannerFlightsUrl({ from: "DEL", to: "JAI", date: "2027-01-05", adults: 3 }));
  assert.equal(url.hostname, "www.skyscanner.co.in");
  assert.equal(url.pathname, "/transport/flights/del/jai/270105/");
  assert.equal(url.searchParams.get("adultsv2"), "3");
  assert.equal(new URL(skyscannerFlightsUrl({ from: "DEL", to: "JAI", date: "soon", adults: 0 })).pathname, "/transport/flights/del/jai/");
  assert.equal(new URL(skyscannerFlightsUrl({ from: "DEL", to: "JAI", adults: 0 })).searchParams.get("adultsv2"), "1");
  assert.match(googleFlightsUrl({ from: "Delhi", to: "Jaipur, India", date: "2027-01-05" }), /q=Flights%20to%20Jaipur%2C%20India%20from%20Delhi%20on%202027-01-05$/);
  assert.equal(rome2rioUrl("Delhi", "Jaipur, India"), "https://www.rome2rio.com/map/Delhi/Jaipur%2C%20India");
});

test("directions and bus links build from place names", async () => {
  const { googleMapsDirectionsUrl, redbusUrl } = await import("./links.ts");
  const url = new URL(googleMapsDirectionsUrl("New Delhi", "Jaipur, India", "transit"));
  assert.equal(url.searchParams.get("origin"), "New Delhi");
  assert.equal(url.searchParams.get("destination"), "Jaipur, India");
  assert.equal(url.searchParams.get("travelmode"), "transit");
  assert.equal(url.searchParams.get("api"), "1");
  assert.equal(redbusUrl("New Delhi", "Jaipur"), "https://www.redbus.in/bus-tickets/new-delhi-to-jaipur");
  assert.equal(redbusUrl(" Pondicherry ", "Kerala Backwaters"), "https://www.redbus.in/bus-tickets/pondicherry-to-kerala-backwaters");
});
