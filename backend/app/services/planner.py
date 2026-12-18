"""Planner domain logic shared by the /plan and /plan/stream endpoints.

Everything that decides *what* gets planned (day count, dates, prompt text) and
everything that cleans up model output before it reaches the browser lives here,
so the two endpoints cannot drift apart.
"""
from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any

from fastapi import HTTPException

from app.integrations.openrouter import generate_json
from app.schemas.planner import PlannerRequest

MAX_TRIP_DAYS = 21
VALID_PERIODS = ("morning", "afternoon", "evening", "flexible")


# --------------------------------------------------------------------------- dates & duration

def resolve_duration(prompt: str, selected: str) -> str:
    """An explicit duration in the prompt ("4-day", "2 weeks") overrides the selector."""
    days = re.search(r"\b(\d{1,2})\s*[- ]?days?\b", prompt, re.I)
    if days:
        return f"{int(days.group(1))} days"
    weeks = re.search(r"\b(\d{1,2})\s*[- ]?weeks?\b", prompt, re.I)
    if weeks:
        return f"{int(weeks.group(1)) * 7} days"
    return selected


def parse_trip_dates(start: str, end: str) -> tuple[date | None, date | None]:
    """Validate the optional travel-date pair. Both or neither must be supplied."""
    start, end = (start or "").strip(), (end or "").strip()
    if bool(start) != bool(end):
        raise HTTPException(400, "Please provide both a start date and an end date, or leave both blank.")
    if not start:
        return None, None
    try:
        start_date, end_date = date.fromisoformat(start), date.fromisoformat(end)
    except ValueError:
        raise HTTPException(400, "Travel dates must use the YYYY-MM-DD format.") from None
    if end_date < start_date:
        raise HTTPException(400, "Your return date must be on or after your departure date.")
    if start_date < date.today() - timedelta(days=1):
        raise HTTPException(400, "Your departure date is in the past.")
    return start_date, end_date


def resolve_trip_days(data: PlannerRequest) -> int | None:
    """Number of itinerary days. Concrete travel dates are authoritative; otherwise an
    explicit duration in the prompt, otherwise the duration selector."""
    start_date, end_date = parse_trip_dates(data.startDate, data.endDate)
    if start_date and end_date:
        return (end_date - start_date).days + 1
    match = re.search(r"\d+", resolve_duration(data.prompt, data.duration))
    return int(match.group()) if match else None


def duration_label(days: int | None, fallback: str) -> str:
    if days is None:
        return fallback
    return "1 day" if days == 1 else f"{days} days"


_ORDINALS = {"first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7}


def days_from_text(text: str, total_days: int) -> list[int]:
    """Day numbers a change request names: "day 2", "days 2 and 4", "day 3-5", "first day", "last day"."""
    lower = text.lower()
    found: set[int] = set()
    for start, end in re.findall(r"\bdays?\s*(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\b", lower):
        found.update(range(int(start), int(end) + 1))
    for group in re.findall(r"\bdays?\s+((?:\d{1,2}\s*(?:,|and|&)?\s*)+)", lower):
        found.update(int(n) for n in re.findall(r"\d{1,2}", group))
    for word, number in _ORDINALS.items():
        if re.search(rf"\b{word} day\b", lower):
            found.add(number)
    if re.search(r"\b(last|final|departure) day\b", lower):
        found.add(total_days)
    if re.search(r"\b(arrival) day\b", lower):
        found.add(1)
    return sorted(n for n in found if 1 <= n <= total_days)


def dates_label(data: PlannerRequest) -> str:
    if data.startDate and data.endDate:
        return f"{data.startDate} to {data.endDate} (inclusive)"
    return "Flexible"


def timing_rules(data: PlannerRequest) -> str:
    """Arrival/departure guidance so the model never invents flights or check-in times."""
    arrival = (data.arrivalTime or "Not sure").strip()
    departure = (data.departureTime or "Not sure").strip()
    lines = [f"ARRIVAL ON DAY 1: {arrival}. DEPARTURE ON THE LAST DAY: {departure}."]
    if arrival.lower() == "not sure":
        lines.append("Arrival time is unknown: keep Day 1 light, start it no earlier than the afternoon, and do not invent a flight or train.")
    elif arrival.lower() != "already there":
        lines.append(f"Plan nothing on Day 1 before the traveller arrives in the {arrival.lower()}.")
    if departure.lower() == "not sure":
        lines.append("Departure time is unknown: keep the last day light, end by early afternoon, and do not invent a flight, airport or check-in time.")
    else:
        lines.append(f"The traveller leaves in the {departure.lower()} of the last day; finish activities with time to get there.")
    lines.append("estimatedCost must be digits only (no currency symbol or words), the total for the whole party in the stated currency; use 0 for free.")
    return "\n".join(lines)


def history_text(data: PlannerRequest, limit: int = 12, max_chars: int = 4000) -> str:
    return "\n".join(
        f"{turn.role.upper()}: {turn.content[:max_chars]}"
        for turn in data.messages[-limit:]
        if turn.role in {"user", "assistant"}
    )


def planner_prompt(data: PlannerRequest) -> str:
    days = resolve_trip_days(data)
    duration = duration_label(days, resolve_duration(data.prompt, data.duration))
    history = history_text(data)
    if data.mode == "discover":
        return f"""You are VOYAGE, an expert travel discovery planner. Recommend 3 to 5 distinct, practical destinations. Respect duration, travellers, total budget, currency, dates and age group. Explain specifically why each fits. Give realistic approximate total trip budgets, not live quotes. Never invent bookings, live availability, schedules or prices. Return only JSON object with key destinations, an array of objects containing name,country,tagline,description,whyItFits,estimatedBudget,currency,bestFor,highlights,latitude,longitude. latitude and longitude are required decimal numbers.
REQUEST: {data.prompt}
DURATION: {duration}; TRAVELLERS: {data.travellers}; TOTAL BUDGET: {data.budget} {data.currency}; DATES: {dates_label(data)}; AGE GROUP: {data.ageGroups or data.ageGroup}
HISTORY: {history}"""
    return f"""You are VOYAGE, an expert travel designer. Produce a detailed, realistic itinerary. Follow the latest request and history; respect budget, traveller count and exact duration; create exactly {duration} (one dailyItinerary entry per day); group nearby attractions; include realistic travel times, meal breaks, rest, local experiences, transport, stay neighbourhoods and practical notes. All costs are estimates, never claim bookings or live availability. Avoid vague activities and fabricated schedules. For every activity give "why": one short sentence (under 25 words) saying why it suits this traveller, this budget or this day, never a repeat of the description. Return only JSON matching this shape:
{{"title":"string","destination":"string","overview":"string","duration":"string","estimatedBudget":"string","currency":"string","cities":[{{"name":"string","days":"string","description":"string","highlights":["string"]}}],"dailyItinerary":[{{"day":"Day 1","location":"string","title":"string","activities":[{{"period":"morning|afternoon|evening|flexible","time":"string","title":"string","description":"string","duration":"string","estimatedCost":"string","localTip":"string","why":"string"}}],"transport":"string","stay":"string"}}],"practicalNotes":["string"]}}
TRIP DETAILS: {duration}; travellers={data.travellers}; budget={data.budget} {data.currency}; dates={dates_label(data)}; age={data.ageGroups or data.ageGroup}
{timing_rules(data)}
HISTORY: {history}
LATEST REQUEST: {data.prompt}"""


# --------------------------------------------------------------------------- output sanitising

def _text(value: Any, limit: int = 2000) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, tuple)):
        value = ", ".join(_text(item, limit) for item in value if item is not None)
    return str(value).strip()[:limit]


def _text_list(value: Any, limit: int = 12, separators: str = r"[;\n·]") -> list[str]:
    if isinstance(value, str):
        items = [part.strip() for part in re.split(separators, value)]
    elif isinstance(value, list):
        items = [_text(item, 300) for item in value]
    else:
        items = []
    return [item for item in items if item][:limit]


def _period(value: Any, time_text: str) -> str:
    period = _text(value, 40).lower()
    for valid in VALID_PERIODS:
        if valid in period:
            return valid
    if "night" in period or "dinner" in period:
        return "evening"
    if "noon" in period or "lunch" in period:
        return "afternoon"
    hour = re.match(r"\s*(\d{1,2})(?::\d{2})?\s*(am|pm)?", time_text, re.I)
    if hour:
        value_hour = int(hour.group(1)) % 24
        suffix = (hour.group(2) or "").lower()
        if suffix == "pm" and value_hour < 12:
            value_hour += 12
        if value_hour < 12:
            return "morning"
        return "afternoon" if value_hour < 17 else "evening"
    return "flexible"


def sanitise_activity(activity: Any) -> dict | None:
    if isinstance(activity, str):
        activity = {"title": activity, "description": activity}
    if not isinstance(activity, dict):
        return None
    title = _text(activity.get("title"), 200)
    description = _text(activity.get("description"), 1500)
    if not title and not description:
        return None
    time_text = _text(activity.get("time"), 60)
    try:
        lat, lng = float(activity.get("lat")), float(activity.get("lng"))
        has_coords = -90 <= lat <= 90 and -180 <= lng <= 180 and not (lat == 0 and lng == 0)
    except (TypeError, ValueError):
        has_coords = False
    return {
        "period": _period(activity.get("period"), time_text),
        "time": time_text,
        "title": title or description[:80],
        "description": description,
        "duration": _text(activity.get("duration"), 80),
        "estimatedCost": _text(activity.get("estimatedCost"), 120),
        "localTip": _text(activity.get("localTip"), 600),
        "why": _text(activity.get("why"), 240),
        "lat": round(lat, 6) if has_coords else None,
        "lng": round(lng, 6) if has_coords else None,
    }


def money_digits(value: Any) -> str:
    """A cost the model wrote ("₹3,500", "3500 INR", 3500) as plain digits, or "" if it has none."""
    text = _text(value, 60).replace(",", "")
    match = re.search(r"\d+(?:\.\d+)?", text)
    if not match:
        return ""
    amount = float(match.group())
    return str(int(round(amount)))


def sanitise_day(day: Any, day_number: int, fallback_location: str = "") -> dict:
    if not isinstance(day, dict):
        raise ValueError(f"Day {day_number} is not an object.")
    raw = day.get("activities")
    activities = [a for a in (sanitise_activity(item) for item in (raw if isinstance(raw, list) else [])) if a]
    if not activities:
        raise ValueError(f"Day {day_number} has no valid activities.")
    return {
        "day": f"Day {day_number}",
        "location": _text(day.get("location"), 160) or fallback_location,
        "title": _text(day.get("title"), 200) or f"Day {day_number}",
        "activities": activities,
        "transport": _text(day.get("transport"), 800),
        "stay": _text(day.get("stay"), 800),
        # Group totals for the day; used for the itemised budget.
        "stayCost": money_digits(day.get("stayCost")),
        "transportCost": money_digits(day.get("transportCost")),
    }


def sanitise_cities(value: Any) -> list[dict]:
    cities = []
    for city in value if isinstance(value, list) else []:
        if isinstance(city, str):
            city = {"name": city}
        if not isinstance(city, dict) or not _text(city.get("name")):
            continue
        cities.append({
            "name": _text(city.get("name"), 120),
            "days": _text(city.get("days"), 60),
            "description": _text(city.get("description"), 800),
            "highlights": _text_list(city.get("highlights"), separators=r"[;,\n·]"),
        })
    return cities[:12]


def sanitise_destinations(value: Any) -> list[dict]:
    destinations = []
    for item in value if isinstance(value, list) else []:
        if not isinstance(item, dict) or not _text(item.get("name")):
            continue
        try:
            lat, lng = float(item.get("latitude")), float(item.get("longitude"))
            coords_ok = -90 <= lat <= 90 and -180 <= lng <= 180
        except (TypeError, ValueError):
            lat = lng = None
            coords_ok = False
        destinations.append({
            "name": _text(item.get("name"), 120),
            "country": _text(item.get("country"), 120),
            "tagline": _text(item.get("tagline"), 200),
            "description": _text(item.get("description"), 1200),
            "whyItFits": _text(item.get("whyItFits"), 1200),
            "estimatedBudget": _text(item.get("estimatedBudget"), 120),
            "currency": _text(item.get("currency"), 8),
            "bestFor": _text_list(item.get("bestFor"), 6, r"[;,\n·]"),
            "highlights": _text_list(item.get("highlights"), 8, r"[;,\n·]"),
            "latitude": lat if coords_ok else None,
            "longitude": lng if coords_ok else None,
        })
    return destinations


# --------------------------------------------------------------------------- non-streaming planner

async def create_plan(data: PlannerRequest) -> dict:
    days = resolve_trip_days(data)  # validates dates for both modes
    if data.mode == "itinerary" and days is not None and not 1 <= days <= MAX_TRIP_DAYS:
        raise HTTPException(400, f"For reliable planning, choose between 1 and {MAX_TRIP_DAYS} days.")

    parsed, model = await generate_json(planner_prompt(data), data.mode)
    if data.mode == "discover":
        destinations = sanitise_destinations(parsed.get("destinations"))
        if not 3 <= len(destinations) <= 5:
            raise HTTPException(502, "OpenRouter returned an invalid destination response.")
        return {"destinations": destinations, "model": model, "provider": "openrouter"}

    raw_days = parsed.get("dailyItinerary")
    if not isinstance(raw_days, list) or not raw_days:
        raise HTTPException(502, "OpenRouter returned an itinerary without any days.")
    if days is not None and len(raw_days) != days:
        raise HTTPException(502, "OpenRouter returned the wrong number of itinerary days.")
    try:
        clean_days = [sanitise_day(day, index + 1) for index, day in enumerate(raw_days)]
    except ValueError as exc:
        raise HTTPException(502, f"OpenRouter returned an invalid itinerary: {exc}") from None
    trip = {
        "title": _text(parsed.get("title"), 200),
        "destination": _text(parsed.get("destination"), 160),
        "overview": _text(parsed.get("overview"), 3000),
        "duration": duration_label(days, _text(parsed.get("duration"), 40)),
        "estimatedBudget": _text(parsed.get("estimatedBudget"), 120) or data.budget,
        "currency": _text(parsed.get("currency"), 8) or data.currency,
        "cities": sanitise_cities(parsed.get("cities")),
        "dailyItinerary": clean_days,
        "practicalNotes": _text_list(parsed.get("practicalNotes"), 20),
    }
    return {"trip": trip, "model": model, "provider": "openrouter"}
