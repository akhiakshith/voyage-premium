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
