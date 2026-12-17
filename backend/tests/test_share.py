"""Share-link endpoints: owner-only control, public read-only view."""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.core.cache import invalidate

OWNER = "11111111-1111-1111-1111-111111111111"
EDITOR = "22222222-2222-2222-2222-222222222222"
TRIP = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
TOKEN = "Ab3_dE5-fG7hJ9kL1mN2pQ"


class FakeQuery:
    def __init__(self, store, op=None, values=None):
        self.store, self.op, self.values, self.filters = store, op, values, {}

    def select(self, *_):
        self.op = self.op or "select"
        return self

    def update(self, values):
        self.op, self.values = "update", values
        return self

    def eq(self, column, value):
        self.filters[column] = value
        return self

    def maybe_single(self):
        return self

    def execute(self):
        row = self.store.get(self.filters.get("id"))
        if self.op == "update" and row is not None:
            row.update(self.values)
        return SimpleNamespace(data=dict(row) if row else None)


class FakeDB:
    def __init__(self, store):
        self.store = store

    def table(self, name):
        assert name == "trips"
        return FakeQuery(self.store)


class FakePublic:
    def __init__(self, store, fail=None):
        self.store, self.fail = store, fail

    def rpc(self, name, params):
        assert name == "get_shared_trip"
        if self.fail:
            raise RuntimeError(self.fail)
        rows = [dict(r) for r in self.store.values() if r.get("share_token") == params["p_token"]]
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=rows))


@pytest.fixture
def store():
    invalidate(f"shared:{TOKEN}")
    return {TRIP: {
        "id": TRIP, "user_id": OWNER, "share_token": None, "shared_at": None,
        "title": "Kyoto in autumn", "destination": "Kyoto, Japan", "duration": "3 days",
        "travellers": 2, "budget": "75000", "currency": "INR", "start_date": None, "end_date": None,
        "itinerary": {"overview": "Temples", "dailyItinerary": [{"day": "Day 1"}], "prompt": "secret prompt", "messages": ["x"]},
    }}


def client_as(user_id, store):
    main.app.dependency_overrides[main.current_user] = lambda: ({"id": user_id, "email": "x@y.z"}, FakeDB(store))
    return TestClient(main.app)


@pytest.fixture(autouse=True)
def clear_overrides():
    yield
    main.app.dependency_overrides.clear()


def test_owner_creates_and_reuses_a_share_link(store):
    client = client_as(OWNER, store)
    first = client.post(f"/api/v1/trips/{TRIP}/share")
    assert first.status_code == 200
    token = first.json()["shareToken"]
    assert main.SHARE_TOKEN_RE.match(token) and first.json()["sharedAt"]
    again = client.post(f"/api/v1/trips/{TRIP}/share")
    assert again.json()["shareToken"] == token  # one link per trip, not a new one per click
    assert client.get(f"/api/v1/trips/{TRIP}/share").json()["shareToken"] == token


def test_only_the_owner_can_share_or_unshare(store):
    client = client_as(EDITOR, store)
    assert client.post(f"/api/v1/trips/{TRIP}/share").status_code == 403
    assert client.delete(f"/api/v1/trips/{TRIP}/share").status_code == 403
    assert client.get(f"/api/v1/trips/{TRIP}/share").status_code == 403


def test_missing_trip_and_bad_id(store):
    client = client_as(OWNER, store)
    assert client.post("/api/v1/trips/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/share").status_code == 404
    assert client.post("/api/v1/trips/not-a-uuid/share").status_code == 400


def test_public_view_returns_only_the_plan(store, monkeypatch):
    store[TRIP]["share_token"] = TOKEN
    monkeypatch.setattr(main, "create_client", lambda *_: FakePublic(store))
    response = TestClient(main.app).get(f"/api/v1/shared/{TOKEN}")
    assert response.status_code == 200
    trip = response.json()["trip"]
    assert trip["title"] == "Kyoto in autumn"
    assert set(trip["itinerary"]) == {"overview", "dailyItinerary"}  # no prompt, no messages
    assert "user_id" not in trip and "id" not in trip and "share_token" not in trip


def test_public_view_rejects_bad_and_unknown_tokens(store, monkeypatch):
    monkeypatch.setattr(main, "create_client", lambda *_: FakePublic(store))
    client = TestClient(main.app)
    assert client.get("/api/v1/shared/short").status_code == 404
    assert client.get("/api/v1/shared/" + "Z" * 22).status_code == 404


def test_stopping_sharing_clears_the_public_cache(store, monkeypatch):
    store[TRIP]["share_token"] = TOKEN
    monkeypatch.setattr(main, "create_client", lambda *_: FakePublic(store))
    assert TestClient(main.app).get(f"/api/v1/shared/{TOKEN}").status_code == 200
    owner = client_as(OWNER, store)
    assert owner.delete(f"/api/v1/trips/{TRIP}/share").status_code == 204
    assert store[TRIP]["share_token"] is None
    main.app.dependency_overrides.clear()
    assert TestClient(main.app).get(f"/api/v1/shared/{TOKEN}").status_code == 404


def test_missing_migration_gives_a_clear_message(store, monkeypatch):
    monkeypatch.setattr(main, "create_client", lambda *_: FakePublic(store, fail="Could not find the function public.get_shared_trip (PGRST202)"))
    response = TestClient(main.app).get(f"/api/v1/shared/{TOKEN}")
    assert response.status_code == 503
    assert "202612170001" in response.json()["detail"]
