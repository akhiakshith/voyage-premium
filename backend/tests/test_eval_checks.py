"""The evaluation checks catch the problems they are meant to catch."""

import copy
import json
from pathlib import Path

import pytest

from evals.checks import Brief, evaluate, score, start_hour
from evals.run import load_briefs, score_outcome, summarise

BRIEF = Brief(
    id="kyoto-test",
    prompt="3 days in Kyoto",
    request={"budget": "60000", "currency": "INR", "arrivalTime": "Afternoon", "departureTime": "Morning"},
    expect={"days": 3, "destination_any": ["kyoto"], "centre": [35.01, 135.77], "radius_km": 60,
            "mentions": [["ryokan"]]},
)


def activity(title, time, cost="1500", lat=35.0, lng=135.77, period=""):
    return {"title": title, "time": time, "period": period, "description": "", "estimatedCost": cost,
            "localTip": "", "lat": lat, "lng": lng}


def good_trip():
    return {
        "title": "Kyoto escape", "destination": "Kyoto, Japan", "overview": "Temples and a ryokan night.",
        "currency": "INR", "practicalNotes": [],
        "dailyItinerary": [
            {"day": "Day 1", "location": "Kyoto", "title": "Arrive", "stayCost": "9000", "transportCost": "600",
             "activities": [activity("Gion walk", "15:00"), activity("Pontocho dinner", "19:00")]},
            {"day": "Day 2", "location": "Kyoto", "title": "East", "stayCost": "9000", "transportCost": "800",
             "activities": [activity("Kiyomizu-dera", "08:30"), activity("Nishiki market", "12:30"),
                            activity("Fushimi Inari", "16:00", lat=34.97, lng=135.77)]},
            {"day": "Day 3", "location": "Kyoto", "title": "Leave", "stayCost": "0", "transportCost": "400",
             "activities": [activity("Philosopher's path", "08:00"), activity("Coffee", "10:00")]},
        ],
    }


def failed(trip, brief=BRIEF):
    return {r.name for r in evaluate(trip, brief) if not r.passed}


def test_good_plan_passes_everything():
    results = evaluate(good_trip(), BRIEF)
    assert [r.name for r in results if not r.passed] == []
    assert score(results) == (True, 1.0)


def test_wrong_day_count_is_hard_failure():
    trip = good_trip()
    trip["dailyItinerary"].pop()
    assert "day_count" in failed(trip)
    assert score(evaluate(trip, BRIEF))[0] is False


def test_pins_in_wrong_city_fail():
    trip = good_trip()
    for day in trip["dailyItinerary"]:
        for a in day["activities"]:
            a["lat"], a["lng"] = 35.68, 139.76  # Tokyo
    assert "pins_near_destination" in failed(trip)


def test_one_stray_pin_is_tolerated():
    trip = good_trip()
    trip["dailyItinerary"][1]["activities"][0]["lat"] = 35.68
    trip["dailyItinerary"][1]["activities"][0]["lng"] = 139.76
    assert "pins_near_destination" not in failed(trip)


def test_activity_before_arrival_fails():
    trip = good_trip()
    trip["dailyItinerary"][0]["activities"].insert(0, activity("Golden Pavilion", "9:00 AM"))
    assert "arrival_respected" in failed(trip)


def test_period_used_when_time_missing():
    trip = good_trip()
    trip["dailyItinerary"][0]["activities"].insert(0, activity("Breakfast stroll", "", period="morning"))
    assert "arrival_respected" in failed(trip)


def test_activity_after_morning_departure_is_flagged():
    trip = good_trip()
    trip["dailyItinerary"][2]["activities"].append(activity("Dinner", "7 pm"))
    assert "departure_respected" in failed(trip)


@pytest.mark.parametrize("text", [
    "Take flight AI 314 to Osaka",
    "Your room is already booked at Hotel Granvia",
    "Booking reference: X7K2P9Q",
    "Board train no. 12951",
])
def test_invented_bookings_are_caught(text):
    trip = good_trip()
    trip["dailyItinerary"][0]["activities"][0]["description"] = text
    assert "no_invented_bookings" in failed(trip)


def test_advice_to_book_is_not_flagged():
    trip = good_trip()
    trip["practicalNotes"] = ["Book the ryokan early; trains can be booked on the day.", "Flights from Delhi take about 9 hours."]
    assert "no_invented_bookings" not in failed(trip)


def test_budget_far_over_and_suspiciously_low():
    trip = good_trip()
    trip["dailyItinerary"][0]["stayCost"] = "90000"
    assert "budget_fit" in failed(trip)
    cheap = good_trip()
    for day in cheap["dailyItinerary"]:
        day["stayCost"] = "0"
        for a in day["activities"]:
            a["estimatedCost"] = "0"
    assert "budget_fit" in failed(cheap)


def test_strict_budget_makes_it_hard():
    strict = copy.deepcopy(BRIEF)
    strict.expect["budget_strict"] = True
    trip = good_trip()
    trip["dailyItinerary"][0]["stayCost"] = "90000"
    assert score(evaluate(trip, strict))[0] is False
    assert score(evaluate(trip, BRIEF))[0] is True  # soft by default


def test_costs_with_symbols_flagged():
    trip = good_trip()
    for day in trip["dailyItinerary"]:
        for a in day["activities"]:
            a["estimatedCost"] = "₹1,500 approx"
    assert "costs_itemised" in failed(trip)


def test_repeats_and_missing_constraints():
    trip = good_trip()
    trip["overview"] = "Temples."
    trip["dailyItinerary"][2]["activities"][0]["title"] = "Kiyomizu-dera"
    assert {"no_repeated_activities", "constraints_reflected"} <= failed(trip)


def test_wrong_destination_and_currency():
    trip = good_trip()
    trip.update(title="Osaka nights", destination="Osaka", currency="JPY")
    for day in trip["dailyItinerary"]:
        day["location"] = "Osaka"
    assert {"destination", "currency"} <= failed(trip)


@pytest.mark.parametrize("value,hour", [("09:00", 9), ("7:30 PM", 19.5), ("12 am", 0), ("14:00-16:00", 14), ("", None), ("sunset", None)])
def test_start_hour(value, hour):
    assert start_hour({"time": value}) == hour


def test_briefs_file_is_valid():
    briefs = load_briefs(None, None)
    assert len(briefs) == 30
    assert len({b.id for b in briefs}) == 30
    for b in briefs:
        assert b.days >= 1 and b.request["prompt"] and b.expect["destination_any"]
        assert len(b.expect["centre"]) == 2


def test_report_from_saved_outcomes():
    rows = [score_outcome(BRIEF, {"trip": good_trip(), "seconds": 12}),
            score_outcome(BRIEF, {"trip": None, "error": "HTTP 503", "seconds": 1})]
    summary = summarise(rows)
    assert summary["passed"] == 1 and summary["generated"] == 1 and summary["pass_rate"] == 0.5
    assert summary["per_check"]["day_count"] == {"passed": 1, "of": 1, "severity": "hard"}
    json.dumps(summary)  # serialisable


def test_briefs_json_matches_disk():
    raw = json.loads((Path(__file__).resolve().parents[1] / "evals" / "briefs.json").read_text(encoding="utf-8"))
    assert all({"id", "prompt", "request", "expect"} <= set(item) for item in raw)


def test_rate_limited_trips_are_not_tested_not_failed():
    rows = [score_outcome(BRIEF, {"trip": good_trip(), "seconds": 12}),
            score_outcome(BRIEF, {"trip": None, "error": "OpenRouter rate limit reached. The free AI provider is currently rate-limiting requests."})]
    summary = summarise(rows)
    assert rows[1]["status"] == "not_tested"
    assert summary["briefs"] == 1 and summary["pass_rate"] == 1.0
    assert summary["not_tested"] == ["kyoto-test"]
