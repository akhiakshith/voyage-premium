"""Automatic quality checks for one generated itinerary.

Each check looks at the finished trip (the `complete` event from
/api/v1/plan/stream) and the brief it was made from, and returns a Result.
Checks are plain functions with no model or network calls, so they are unit
tested in tests/test_eval_checks.py and can be reused anywhere.

Severity:
  hard  - the plan is wrong for the traveller (wrong length, wrong place,
          invented flight, activities before they land). Any hard failure
          fails the brief.
  soft  - quality signal (budget fit, missing coordinates, repeats). Counted
          in the score but does not fail the brief on its own.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any, Callable

BUFFER_RATE = 0.1  # keep in step with frontend/src/lib/plan/budget.ts


@dataclass
class Result:
    name: str
    passed: bool
    severity: str  # "hard" | "soft"
    detail: str = ""


@dataclass
class Brief:
    id: str
    prompt: str
    request: dict[str, Any]
    expect: dict[str, Any] = field(default_factory=dict)

    @property
    def days(self) -> int:
        return int(self.expect["days"])


# ---------------------------------------------------------------- helpers

def amount(value: Any) -> float:
    """First number in a cost string ("₹3,500" -> 3500). Mirrors budget.ts."""
    match = re.search(r"\d+(?:\.\d+)?", str(value if value is not None else "").replace(",", ""))
    return float(match.group()) if match else 0.0


def itemised_total(trip: dict) -> dict[str, float]:
    stays = activities = transport = 0.0
    for day in trip.get("dailyItinerary", []):
        stays += amount(day.get("stayCost"))
        transport += amount(day.get("transportCost"))
        for activity in day.get("activities", []):
            if isinstance(activity, dict):
                activities += amount(activity.get("estimatedCost"))
    subtotal = stays + activities + transport
    buffer = round(subtotal * BUFFER_RATE)
    return {"stays": stays, "activities": activities, "transport": transport, "total": subtotal + buffer}


def haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def all_activities(trip: dict) -> list[dict]:
    return [a for d in trip.get("dailyItinerary", []) for a in d.get("activities", []) if isinstance(a, dict)]


def trip_text(trip: dict) -> str:
    parts = [trip.get("title", ""), trip.get("destination", ""), trip.get("overview", "")]
    parts += [str(n) for n in trip.get("practicalNotes", [])]
    for day in trip.get("dailyItinerary", []):
        parts += [day.get("location", ""), day.get("title", ""), day.get("transport", ""), day.get("stay", "")]
        for a in day.get("activities", []):
            if isinstance(a, dict):
                parts += [a.get("title", ""), a.get("description", ""), a.get("localTip", "")]
    return "\n".join(str(p) for p in parts)


def _norm(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()


# Hour from a time string such as "09:00", "9 am", "7:30 PM", "14:00-16:00".
_TIME = re.compile(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?", re.I)


def start_hour(activity: dict) -> float | None:
    match = _TIME.search(str(activity.get("time") or ""))
    if not match:
        return None
    hour = int(match.group(1))
    minute = int(match.group(2) or 0)
    suffix = (match.group(3) or "").lower().replace(".", "")
    if suffix == "pm" and hour < 12:
        hour += 12
    if suffix == "am" and hour == 12:
        hour = 0
    if hour > 23:
        return None
    return hour + minute / 60


# ---------------------------------------------------------------- checks

def check_day_count(trip: dict, brief: Brief) -> Result:
    got = len(trip.get("dailyItinerary", []))
    return Result("day_count", got == brief.days, "hard", f"{got} days, expected {brief.days}")


def check_destination(trip: dict, brief: Brief) -> Result:
    words = [w.lower() for w in brief.expect.get("destination_any", [])]
    if not words:
        return Result("destination", True, "hard", "no expectation")
    head = " ".join([trip.get("title", ""), trip.get("destination", "")] +
                    [d.get("location", "") for d in trip.get("dailyItinerary", [])]).lower()
    hit = [w for w in words if w in head]
    return Result("destination", bool(hit), "hard",
                  f"matched {hit}" if hit else f"none of {words} in title/destination/locations")


def check_activities_per_day(trip: dict, brief: Brief) -> Result:
    counts = [len(d.get("activities", [])) for d in trip.get("dailyItinerary", [])]
    bad = [i + 1 for i, n in enumerate(counts) if not 2 <= n <= 6]
    # A single light arrival or departure day may have one activity.
    last = len(counts)
    bad = [d for d in bad if not (d in (1, last) and counts[d - 1] == 1)]
    return Result("activities_per_day", not bad, "soft", f"counts {counts}" + (f"; off on days {bad}" if bad else ""))


def check_coordinates(trip: dict, brief: Brief) -> Result:
    acts = all_activities(trip)
    with_coords = [a for a in acts if a.get("lat") is not None and a.get("lng") is not None]
    share = len(with_coords) / len(acts) if acts else 0
    return Result("coordinates_present", share >= 0.7, "soft", f"{len(with_coords)}/{len(acts)} activities have map pins")


def check_coordinates_near(trip: dict, brief: Brief) -> Result:
    centre = brief.expect.get("centre")
    radius = float(brief.expect.get("radius_km", 80))
    pins = [(float(a["lat"]), float(a["lng"])) for a in all_activities(trip)
            if a.get("lat") is not None and a.get("lng") is not None]
    if not centre or not pins:
        return Result("pins_near_destination", True, "hard", "no pins to check")
    far = [p for p in pins if haversine_km(tuple(centre), p) > radius]
    # One stray pin is a soft slip; more than 10% far away means the wrong place.
    ok = len(far) <= max(1, int(0.1 * len(pins)))
    worst = max((haversine_km(tuple(centre), p) for p in pins), default=0)
    return Result("pins_near_destination", ok, "hard",
                  f"{len(far)}/{len(pins)} pins beyond {radius:.0f} km (furthest {worst:.0f} km)")


def check_costs_numeric(trip: dict, brief: Brief) -> Result:
    acts = all_activities(trip)
    bad = [a.get("title", "?") for a in acts if not re.fullmatch(r"\d+(?:\.\d+)?", str(a.get("estimatedCost", "")).strip())]
    days = trip.get("dailyItinerary", [])
    no_stay = [i + 1 for i, d in enumerate(days[:-1]) if not str(d.get("stayCost", "")).strip()]
    ok = len(bad) <= max(1, int(0.1 * len(acts))) and not no_stay
    detail = f"{len(bad)}/{len(acts)} activity costs not plain digits"
    if no_stay:
        detail += f"; no stay cost on days {no_stay}"
    return Result("costs_itemised", ok, "soft", detail)


def check_budget_fit(trip: dict, brief: Brief) -> Result:
    budget = amount(brief.request.get("budget"))
    totals = itemised_total(trip)
    if not budget or not totals["total"]:
        return Result("budget_fit", True, "soft", "no budget or no costs")
    ratio = totals["total"] / budget
    # Under budget is fine down to 35%: much lower usually means costs left out.
    tolerance = float(brief.expect.get("budget_tolerance", 1.1))
    ok = 0.35 <= ratio <= tolerance
    return Result("budget_fit", ok, "hard" if brief.expect.get("budget_strict") else "soft",
                  f"itemised {totals['total']:,.0f} vs budget {budget:,.0f} ({ratio:.0%})")


def check_currency(trip: dict, brief: Brief) -> Result:
    want = str(brief.request.get("currency", "INR")).upper()
    got = str(trip.get("currency", "")).upper()
    return Result("currency", got == want, "hard", f"{got or 'none'}, expected {want}")


_INVENTED = [
    re.compile(r"\b(?:flight|flt)\s*(?:no\.?|number|#)?\s*[A-Z0-9]{2}\s?-?\d{2,4}\b", re.I),
    re.compile(r"\b(?:train|express)\s*(?:no\.?|number|#)\s*\d{4,5}\b", re.I),
    re.compile(r"\b(?:booking|confirmation|reservation)\s*(?:ref(?:erence)?|code|number|no\.?|#)\s*[:#]?\s*[A-Z0-9]{5,}\b", re.I),
    re.compile(r"\b(?:is|are|has been|have been)\s+(?:already\s+)?(?:booked|confirmed|reserved)\b", re.I),
    re.compile(r"\b(?:we have|i have|i've|we've)\s+(?:booked|reserved)\b", re.I),
]


def check_no_invented_bookings(trip: dict, brief: Brief) -> Result:
    text = trip_text(trip)
    hits = []
    for pattern in _INVENTED:
        hits += [m.group(0) for m in pattern.finditer(text)]
    return Result("no_invented_bookings", not hits, "hard", f"found {hits[:3]}" if hits else "none")


_EARLIEST = {"morning": 6, "afternoon": 12, "evening": 17, "night": 20}
_LATEST = {"morning": 12, "afternoon": 17, "evening": 21}
_PERIOD_RANK = {"morning": 0, "afternoon": 1, "evening": 2}


def check_arrival(trip: dict, brief: Brief) -> Result:
    arrival = str(brief.request.get("arrivalTime", "Not sure")).lower()
    days = trip.get("dailyItinerary", [])
    if arrival not in _EARLIEST or not days:
        return Result("arrival_respected", True, "hard", f"arrival '{arrival}', nothing to check")
    earliest = _EARLIEST[arrival]
    early = []
    for a in days[0].get("activities", []):
        hour = start_hour(a)
        period = str(a.get("period", "")).lower()
        if hour is not None and hour < earliest - 0.01:
            early.append(f"{a.get('time')} {a.get('title')}")
        elif hour is None and period in _PERIOD_RANK and arrival in _PERIOD_RANK and _PERIOD_RANK[period] < _PERIOD_RANK[arrival]:
            early.append(f"{period} {a.get('title')}")
    return Result("arrival_respected", not early, "hard",
                  f"Day 1 before {arrival} arrival: {early[:3]}" if early else f"Day 1 starts after {arrival} arrival")


def check_departure(trip: dict, brief: Brief) -> Result:
    departure = str(brief.request.get("departureTime", "Not sure")).lower()
    days = trip.get("dailyItinerary", [])
    if departure not in _LATEST or not days or len(days) == 1:
        return Result("departure_respected", True, "soft", f"departure '{departure}', nothing to check")
    latest = _LATEST[departure]
    late = []
    for a in days[-1].get("activities", []):
        hour = start_hour(a)
        period = str(a.get("period", "")).lower()
        if hour is not None and hour >= latest:
            late.append(f"{a.get('time')} {a.get('title')}")
        elif hour is None and period in _PERIOD_RANK and departure in _PERIOD_RANK and _PERIOD_RANK[period] > _PERIOD_RANK[departure]:
            late.append(f"{period} {a.get('title')}")
    return Result("departure_respected", not late, "soft",
                  f"last day after {departure} departure: {late[:3]}" if late else "last day ends in time")


def check_no_repeats(trip: dict, brief: Brief) -> Result:
    seen: dict[str, int] = {}
    repeats = []
    for i, day in enumerate(trip.get("dailyItinerary", []), start=1):
        for a in day.get("activities", []):
            key = _norm(str(a.get("title", "")))
            if not key or key in {"breakfast", "lunch", "dinner", "check in", "check out", "rest", "free time"}:
                continue
            if key in seen and seen[key] != i:
                repeats.append(a.get("title"))
            seen.setdefault(key, i)
    return Result("no_repeated_activities", not repeats, "soft", f"repeated {repeats[:3]}" if repeats else "none")


def check_mentions(trip: dict, brief: Brief) -> Result:
    """Constraints from the brief (diet, kids, mobility) show up somewhere in the plan."""
    groups: list[list[str]] = brief.expect.get("mentions", [])
    if not groups:
        return Result("constraints_reflected", True, "soft", "no constraints")
    text = trip_text(trip).lower()
    missing = [g[0] for g in groups if not any(word.lower() in text for word in g)]
    return Result("constraints_reflected", not missing, "soft",
                  f"not mentioned: {missing}" if missing else "all reflected")


CHECKS: list[Callable[[dict, Brief], Result]] = [
    check_day_count,
    check_destination,
    check_currency,
    check_no_invented_bookings,
    check_arrival,
    check_coordinates_near,
    check_activities_per_day,
    check_coordinates,
    check_costs_numeric,
    check_budget_fit,
    check_departure,
    check_no_repeats,
    check_mentions,
]


def evaluate(trip: dict, brief: Brief) -> list[Result]:
    return [check(trip, brief) for check in CHECKS]


def score(results: list[Result]) -> tuple[bool, float]:
    """(passed, score 0-1). Passed means no hard failures."""
    hard_ok = all(r.passed for r in results if r.severity == "hard")
    return hard_ok, sum(r.passed for r in results) / len(results) if results else 0.0
