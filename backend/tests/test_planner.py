"""Planner behaviour tests. OpenRouter is replaced with an in-process fake so these
run without network access or an API key."""
import json
import re
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app, api_limiter, planner_limiter
from app.core.ratelimit import client_key
from app.schemas.planner import PlannerRequest
from app.services.planner import resolve_trip_days, sanitise_activity, sanitise_day

client = TestClient(app)


@pytest.fixture(autouse=True)
def _reset_limits(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    api_limiter.reset()
    planner_limiter.reset()
    yield
    api_limiter.reset()
    planner_limiter.reset()


def day(n, period="morning", highlights_ok=True):
    return {"day": f"Day {n}", "location": "Kyoto", "title": f"Day {n}",
            "activities": [{"period": period, "time": "09:00", "title": f"Temple {n}", "description": "Visit.",
                            "duration": "2h", "estimatedCost": "500 INR", "localTip": "Early."}],
            "transport": "Bus", "stay": "Gion"}


def install_fake(monkeypatch, responder):
    calls = []

    class FakeResponse:
        status_code = 200

        def __init__(self, content):
            self._content = content

        def json(self):
            return {"choices": [{"message": {"content": self._content}, "finish_reason": "stop"}]}

    class FakeAsyncClient:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return None

        async def post(self, url, *, headers, json, **kwargs):
            prompt = json["messages"][-1]["content"]
            calls.append(prompt)
            return FakeResponse(responder(prompt))

    monkeypatch.setattr("app.main.httpx.AsyncClient", FakeAsyncClient)
    return calls


def default_responder(prompt, overview_cities=None, bad_day=None, period="morning"):
    if "Create exactly ONE detailed itinerary day" in prompt:
        n = int(re.search(r"Day (\d+) of", prompt).group(1))
        payload = day(n, period)
        if bad_day == n:
            payload["activities"] = []
        return json.dumps({"dailyItinerary": [payload]})
    return json.dumps({"title": "Kyoto", "destination": "Kyoto, Japan", "overview": "Calm.",
                       "estimatedBudget": "100000", "currency": "INR",
                       "cities": overview_cities if overview_cities is not None
                       else [{"name": "Kyoto", "days": "3", "description": "d", "highlights": ["a"]}],
                       "practicalNotes": ["Carry cash"]})


def stream(payload):
    response = client.post("/api/v1/plan/stream", json=payload)
    events = [json.loads(line) for line in response.text.splitlines() if line.strip()]
    return response, events


def test_stream_completes_with_requested_days(monkeypatch):
    install_fake(monkeypatch, default_responder)
    response, events = stream({"prompt": "Plan a 3-day trip to Kyoto", "duration": "7 days"})
    assert response.status_code == 200
    assert events[-1]["event"] == "complete"
    assert [d["day"] for d in events[-1]["trip"]["dailyItinerary"]] == ["Day 1", "Day 2", "Day 3"]


def test_stream_reports_error_event_instead_of_truncating(monkeypatch):
    # Regression: an invalid day used to raise NameError (undefined logger) inside the
    # generator, cutting the stream off with no error event for the browser.
    install_fake(monkeypatch, lambda p: default_responder(p, bad_day=2))
    _, events = stream({"prompt": "Plan a 3-day trip to Kyoto", "duration": "3 days"})
    kinds = [e["event"] for e in events]
    assert "complete" not in kinds
    assert kinds[-1] == "error"
    assert sum(1 for e in events if e["event"] == "day") == 1


def test_travel_dates_decide_the_number_of_days(monkeypatch):
    calls = install_fake(monkeypatch, default_responder)
    start = date.today() + timedelta(days=30)
    end = start + timedelta(days=10)  # 11 calendar days, selector says 7
    _, events = stream({"prompt": "Trip to Kyoto", "duration": "7 days",
                        "startDate": start.isoformat(), "endDate": end.isoformat()})
    assert events[-1]["event"] == "complete"
    assert len(events[-1]["trip"]["dailyItinerary"]) == 11
    assert events[-1]["trip"]["duration"] == "11 days"
    assert "exactly 11 days" in calls[0]


@pytest.mark.parametrize("start,end,detail", [
    ("hello", "zzz", "YYYY-MM-DD"),
    ("2099-01-10", "2099-01-02", "on or after"),
    ("2099-01-10", "", "both a start date"),
    ("2001-01-01", "2001-01-03", "in the past"),
])
def test_invalid_dates_are_rejected_before_any_ai_call(monkeypatch, start, end, detail):
    calls = install_fake(monkeypatch, default_responder)
    response = client.post("/api/v1/plan/stream", json={"prompt": "Kyoto", "duration": "2 days",
                                                        "startDate": start, "endDate": end})
    assert response.status_code == 400
    assert detail in response.json()["detail"]
    assert calls == []


def test_overlong_trip_is_rejected():
    response = client.post("/api/v1/plan/stream", json={"prompt": "Plan a 30-day trip to Peru"})
    assert response.status_code == 400


def test_model_output_is_normalised_for_the_ui(monkeypatch):
    install_fake(monkeypatch, lambda p: default_responder(
        p, overview_cities=[{"name": "Kyoto", "days": 2, "description": None, "highlights": "temples, tea"}],
        period="Late Morning"))
    _, events = stream({"prompt": "Plan a 1-day trip to Kyoto"})
    trip = events[-1]["trip"]
    assert trip["cities"][0]["highlights"] == ["temples", "tea"]
    assert trip["cities"][0]["days"] == "2"
    assert trip["dailyItinerary"][0]["activities"][0]["period"] == "morning"


def test_activity_period_is_inferred_from_time():
    assert sanitise_activity({"title": "Dinner", "time": "7:30 pm", "period": "?"})["period"] == "evening"
    assert sanitise_activity({"title": "Lunch", "time": "13:00"})["period"] == "afternoon"
    assert sanitise_activity("Free time")["period"] == "flexible"
    with pytest.raises(ValueError):
        sanitise_day({"activities": "nope"}, 1)


def test_discover_drops_invalid_coordinates(monkeypatch):
    destinations = [{"name": n, "country": "JP", "latitude": lat, "longitude": 135.0}
                    for n, lat in (("Kyoto", 35.0), ("Nara", None), ("Osaka", "north"))]
    install_fake(monkeypatch, lambda p: json.dumps({"destinations": destinations}))
    response = client.post("/api/v1/plan", json={"prompt": "Somewhere calm", "mode": "discover"})
    assert response.status_code == 200
    coords = [(d["name"], d["latitude"]) for d in response.json()["destinations"]]
    assert coords == [("Kyoto", 35.0), ("Nara", None), ("Osaka", None)]


def test_unknown_mode_and_oversized_fields_are_rejected():
    assert client.post("/api/v1/plan", json={"prompt": "x", "mode": "admin"}).status_code == 422
    assert client.post("/api/v1/plan", json={"prompt": "x", "budget": "9" * 500}).status_code == 422
    assert client.post("/api/v1/plan", json={"prompt": "   "}).status_code == 422


def test_planner_has_its_own_hourly_limit(monkeypatch):
    install_fake(monkeypatch, lambda p: json.dumps({"title": "t", "destination": "Kyoto", "overview": "o",
                                                    "dailyItinerary": [day(1)]}))
    monkeypatch.setattr(planner_limiter, "limit", 2)
    statuses = [client.post("/api/v1/plan", json={"prompt": "Plan a 1-day trip to Kyoto"}).status_code
                for _ in range(3)]
    assert statuses == [200, 200, 429]
    # Non-planner endpoints are unaffected by the planner budget.
    assert client.get("/api/v1/health").status_code == 200


def test_planner_can_require_sign_in(monkeypatch):
    monkeypatch.setenv("PLANNER_REQUIRE_AUTH", "true")
    response = client.post("/api/v1/plan", json={"prompt": "Plan a 1-day trip to Kyoto"})
    assert response.status_code == 401


class _Req:
    def __init__(self, headers, host="10.0.0.1"):
        self.headers = {k.lower(): v for k, v in headers.items()}
        self.client = type("C", (), {"host": host})()


def test_forwarded_client_ip_requires_shared_secret(monkeypatch):
    monkeypatch.setenv("VOYAGE_PROXY_SECRET", "s3cret-value")
    spoof = _Req({"X-Voyage-Client-IP": "1.2.3.4", "X-Voyage-Proxy-Secret": "wrong"})
    trusted = _Req({"X-Voyage-Client-IP": "1.2.3.4", "X-Voyage-Proxy-Secret": "s3cret-value"})
    assert client_key(spoof) == "10.0.0.1"
    assert client_key(trusted) == "1.2.3.4"


def test_forwarded_for_uses_rightmost_hop_only_when_enabled(monkeypatch):
    req = _Req({"X-Forwarded-For": "6.6.6.6, 203.0.113.9"})
    monkeypatch.delenv("TRUST_PROXY_HEADERS", raising=False)
    assert client_key(req) == "10.0.0.1"
    monkeypatch.setenv("TRUST_PROXY_HEADERS", "true")
    assert client_key(req) == "203.0.113.9"


def test_resolve_trip_days_precedence():
    assert resolve_trip_days(PlannerRequest(prompt="a 4-day trip", duration="7 days")) == 4
    assert resolve_trip_days(PlannerRequest(prompt="a trip", duration="5 days")) == 5
    assert resolve_trip_days(PlannerRequest(prompt="a trip", duration="To confirm")) is None


def test_docs_are_not_public_by_default():
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404


def test_arrival_and_departure_reach_first_and_last_day_prompts(monkeypatch):
    calls = install_fake(monkeypatch, default_responder)
    _, events = stream({"prompt": "Plan a 3-day trip to Kyoto", "arrivalTime": "Evening", "departureTime": "Morning"})
    assert events[-1]["event"] == "complete"
    overview, day1, day2, day3 = calls
    assert "ARRIVAL ON DAY 1: Evening" in overview
    assert "before the traveller arrives in the evening" in day1
    assert "ARRIVAL ON DAY 1" not in day2
    assert "leaves in the morning" in day3


def test_unknown_timing_forbids_invented_flights(monkeypatch):
    calls = install_fake(monkeypatch, default_responder)
    stream({"prompt": "Plan a 2-day trip to Kyoto"})
    assert "do not invent a flight" in calls[1]
    assert "digits only" in calls[2]


def test_activity_coordinates_are_kept_only_when_valid():
    assert sanitise_activity({"title": "Kinkaku-ji", "lat": 35.0394, "lng": "135.7292"})["lat"] == 35.0394
    assert sanitise_activity({"title": "Free time", "lat": None, "lng": None})["lat"] is None
    assert sanitise_activity({"title": "Nowhere", "lat": 0, "lng": 0})["lng"] is None
    assert sanitise_activity({"title": "Bad", "lat": 123, "lng": 10})["lat"] is None


from app.services.planner import days_from_text, money_digits  # noqa: E402


def test_days_from_text():
    assert days_from_text("make Day 2 slower", 4) == [2]
    assert days_from_text("swap things on days 2 and 4", 4) == [2, 4]
    assert days_from_text("day 1-3 are too busy", 4) == [1, 2, 3]
    assert days_from_text("change the last day", 5) == [5]
    assert days_from_text("make it cheaper", 3) == []
    assert days_from_text("day 9", 3) == []


def test_money_digits():
    assert money_digits("₹3,500") == "3500"
    assert money_digits("approx 1200 INR per night") == "1200"
    assert money_digits("included") == ""


def _plan(total=3):
    return {"title": "Kyoto", "destination": "Kyoto", "overview": "o", "cities": [],
            "dailyItinerary": [day(n) for n in range(1, total + 1)]}


def test_refine_changes_only_the_named_day(monkeypatch):
    calls = install_fake(monkeypatch, default_responder)
    response = client.post("/api/v1/plan/refine", json={
        "prompt": "Kyoto", "trip": _plan(), "instruction": "Make Day 2 slower"})
    assert response.status_code == 200
    body = response.json()
    assert body["changedDays"] == [2]
    assert len(calls) == 1 and "Make Day 2 slower" in calls[0] and "CURRENT VERSION OF THIS DAY" in calls[0]
    assert body["trip"]["dailyItinerary"][0] == _plan()["dailyItinerary"][0]


def test_refine_routes_whole_trip_requests(monkeypatch):
    def responder(prompt):
        if "CHANGE REQUEST" in prompt:
            return json.dumps({"days": [1, 3], "summary": "Cheaper food and stays."})
        return default_responder(prompt)
    calls = install_fake(monkeypatch, responder)
    body = client.post("/api/v1/plan/refine", json={
        "prompt": "Kyoto", "trip": _plan(), "instruction": "make it cheaper"}).json()
    assert body["changedDays"] == [1, 3]
    assert body["summary"] == "Cheaper food and stays."
    assert len(calls) == 3


def test_refine_with_explicit_day_buttons_and_bad_input(monkeypatch):
    install_fake(monkeypatch, lambda p: json.dumps({"days": [], "summary": ""}) if "CHANGE REQUEST" in p else default_responder(p))
    ok = client.post("/api/v1/plan/refine", json={"prompt": "Kyoto", "trip": _plan(), "instruction": "more food", "dayNumbers": [3]})
    assert ok.json()["changedDays"] == [3]
    vague = client.post("/api/v1/plan/refine", json={"prompt": "Kyoto", "trip": _plan(), "instruction": "hmm"})
    assert vague.status_code == 422
    empty = client.post("/api/v1/plan/refine", json={"prompt": "Kyoto", "trip": {"destination": "x"}, "instruction": "Day 1 slower"})
    assert empty.status_code == 400


def test_activity_keeps_a_short_why_line_and_tolerates_none():
    kept = sanitise_activity({"title": "Amber Fort", "why": "  Early slots avoid the heat and crowds.  "})
    assert kept["why"] == "Early slots avoid the heat and crowds."
    assert sanitise_activity({"title": "Amber Fort"})["why"] == ""
    assert len(sanitise_activity({"title": "x", "why": "y" * 900})["why"]) <= 240
