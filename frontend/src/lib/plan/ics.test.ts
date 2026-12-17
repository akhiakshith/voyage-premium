import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, buildIcs, foldLine, parseDurationMinutes, parseStart } from "./ics.ts";

const plan = {
  title: "Kyoto, in autumn; for two",
  destination: "Kyoto",
  dailyItinerary: [
    { day: "Day 1", location: "Kyoto", title: "Arrive", stay: "Ryokan", activities: [
      { time: "15:30", title: "Hanami-koji walk", duration: "1.5 hours", description: "Lanterns" },
      { time: "19:00-21:00", title: "Dinner", localTip: "Book a river deck" },
    ] },
    { day: "Day 2", location: "Kyoto", title: "East", activities: [
      { period: "morning", title: "Fushimi Inari", duration: "2 hours" },
      { period: "flexible", title: "Free time" },
      "Coffee stop",
    ] },
  ],
};

test("parses times and durations", () => {
  assert.equal(parseStart("15:30"), 15 * 60 + 30);
  assert.equal(parseStart("7:30 PM"), 19 * 60 + 30);
  assert.equal(parseStart("12 am"), 0);
  assert.equal(parseStart("sunset"), null);
  assert.equal(parseDurationMinutes("1.5 hours"), 90);
  assert.equal(parseDurationMinutes("45 min"), 45);
  assert.equal(parseDurationMinutes(""), 60);
  assert.equal(addDays("2027-01-31", 1), "2027-02-01");
});

test("builds one all-day event per day and one per activity", () => {
  const ics = buildIcs(plan, "2027-11-15", new Date("2026-12-17T00:00:00Z"));
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 2 + 5);
  assert.match(ics, /DTSTART:20271115T153000\r\nDTEND:20271115T170000/);
  assert.match(ics, /DTSTART:20271115T190000\r\nDTEND:20271115T210000/); // range end wins
  assert.match(ics, /DTSTART:20271116T090000\r\nDTEND:20271116T110000/); // period fallback
  assert.match(ics, /DTSTART;VALUE=DATE:20271116\r\nDTEND;VALUE=DATE:20271117\r\nSUMMARY:Free time/);
  assert.match(ics, /SUMMARY:Coffee stop/);
  assert.match(ics, /X-WR-CALNAME:Kyoto\\, in autumn\\; for two/);
  assert.match(ics, /DESCRIPTION:Lanterns/);
  assert.match(ics, /Local tip: Book a river deck/);
});

test("lines are folded to 75 octets, multibyte safe", () => {
  const long = "DESCRIPTION:" + "Kiyomizu-dera ₹ 清水寺 ".repeat(12);
  const folded = foldLine(long);
  for (const line of folded.split("\r\n")) {
    assert.ok(new TextEncoder().encode(line).length <= 75, line);
  }
  assert.equal(folded.split("\r\n").map((l, i) => (i ? l.slice(1) : l)).join(""), long);
});

test("rejects a bad start date", () => {
  assert.throws(() => buildIcs(plan, "15/11/2027"), /valid start date/);
});
