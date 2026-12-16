import json as jsonlib

import pytest
from fastapi.testclient import TestClient
from app.main import app, resolve_duration, PlannerRequest, planner_prompt

client = TestClient(app)

def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["service"] == "voyage-api"

def test_explicit_duration_overrides_selector():
    assert resolve_duration("Plan a 4-day trip", "7 days") == "4 days"

def test_weeks_are_normalized():
    assert resolve_duration("Plan a 2 week trip", "7 days") == "14 days"

def test_planner_prompt_preserves_constraints():
    data = PlannerRequest(prompt="Romantic adventure", duration="4 days", travellers="2", budget="100000", currency="INR")
    prompt = planner_prompt(data)
    assert "4 days" in prompt
    assert "100000 INR" in prompt
    assert "travellers=2" in prompt

def test_authenticated_routes_reject_missing_token():
    response = client.get("/api/v1/trips")
    assert response.status_code == 401

def test_planner_requires_openrouter_api_key(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    response = client.post("/api/v1/plan", json={"prompt": "A week in Japan"})

    assert response.status_code == 503
    assert response.json()["detail"] == "OPENROUTER_API_KEY is not configured for the FastAPI service."

def test_openrouter_response_parses_seven_day_itinerary(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.setenv("OPENROUTER_MODEL", "openrouter/free")
    monkeypatch.setenv("GEMINI_API_KEY", "unused-test-key")

    trip = {
        "title": "Seven Days in Japan",
        "destination": "Japan",
        "overview": "A balanced week in Japan.",
        "duration": "7 days",
        "estimatedBudget": "200000",
        "currency": "INR",
        "cities": [{"name": "Tokyo", "days": "7 days", "description": "A varied city stay.", "highlights": ["food", "temples"]}],
        "dailyItinerary": [
            {
                "day": f"Day {day_number}",
                "location": "Tokyo",
                "title": f"Experience {day_number}",
                "activities": [{
                    "period": "morning",
                    "time": "09:00",
                    "title": "Local experience",
                    "description": "Explore a local area.",
                    "duration": "2 hours",
                    "estimatedCost": "2000 INR",
                    "localTip": "Arrive early.",
                }],
                "transport": "Use local rail.",
                "stay": "Stay near a station.",
            }
            for day_number in range(1, 8)
        ],
        "practicalNotes": ["Carry an IC card."],
    }
    request_capture = {"urls": []}

    class FakeResponse:
        status_code = 200

        def json(self):
            return {"choices": [{"message": {"content": jsonlib.dumps(trip)}}]}

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, headers, json, **kwargs):
            request_capture["urls"].append(url)
            request_capture.update({"url": url, "headers": headers, "body": json})
            return FakeResponse()

    monkeypatch.setattr("app.main.httpx.AsyncClient", FakeAsyncClient)

    response = client.post(
        "/api/v1/plan",
        json={
            "prompt": "Plan a 7-day trip to Japan starting in Bengaluru.",
            "duration": "7 days",
            "travellers": "2",
            "budget": "200000",
            "currency": "INR",
        },
    )

    assert response.status_code == 200
    assert response.json()["provider"] == "openrouter"
    assert response.json()["model"] == "openrouter/free"
    assert len(response.json()["trip"]["dailyItinerary"]) == 7
    assert request_capture["url"].endswith("/chat/completions")
    assert len(request_capture["urls"]) == 1
    assert request_capture["headers"]["Authorization"] == "Bearer test-key"
    assert request_capture["body"]["response_format"] == {"type": "json_object"}


@pytest.mark.parametrize(
    ("status_code", "expected_status", "expected_detail"),
    [
        (401, 502, "OpenRouter rejected its credentials."),
        (429, 503, "OpenRouter rate limit reached."),
        (503, 503, "OpenRouter is temporarily unavailable (503)."),
    ],
)
def test_openrouter_errors_are_reported_without_provider_fallback(
    monkeypatch, status_code, expected_status, expected_detail
):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_API_KEY", "unused-test-key")
    request_urls = []

    class FakeResponse:
        def __init__(self):
            self.status_code = status_code

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, **kwargs):
            request_urls.append(url)
            return FakeResponse()

    monkeypatch.setattr("app.main.httpx.AsyncClient", FakeAsyncClient)

    response = client.post(
        "/api/v1/plan",
        json={"prompt": "Plan a 7-day trip to Japan.", "duration": "7 days"},
    )

    assert response.status_code == expected_status
    assert response.json()["detail"].startswith(expected_detail)
    assert request_urls == ["https://openrouter.ai/api/v1/chat/completions"]
