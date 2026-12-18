import httpx
from fastapi.testclient import TestClient

import app.orbit.api as orbit_api
from app.main import app
from app.orbit.providers.openai_compat import OpenAICompatProvider
from app.orbit.providers.types import ProviderConfig
from app.orbit.router import OrbitLLM


def llm_with(groq_key, zai_key, handler=lambda r: httpx.Response(200, json={"data": [{"id": "groq-model"}]})):
    def mk(name, key):
        return OpenAICompatProvider(ProviderConfig(name, f"https://{name}.test/v1", key, f"{name}-model"),
                                    transport=httpx.MockTransport(handler))
    return OrbitLLM({"groq": mk("groq", groq_key), "zai": mk("zai", zai_key)})


def client_for(llm):
    app.dependency_overrides[orbit_api.get_llm] = lambda: llm
    return TestClient(app)


def teardown_function():
    app.dependency_overrides.clear()


def test_health_ok_degraded_unavailable_and_no_secrets():
    secret = "SECRET-KEY-VALUE"
    r = client_for(llm_with(secret, secret)).get("/api/orbit/health")
    assert r.status_code == 200 and r.json()["status"] == "ok" and secret not in r.text
    assert client_for(llm_with(secret, None)).get("/api/orbit/health").json()["status"] == "degraded"
    assert client_for(llm_with(None, None)).get("/api/orbit/health").json()["status"] == "unavailable"


def test_health_is_public_and_minimal():
    body = client_for(llm_with("k", "k")).get("/api/orbit/health").json()
    assert set(body["providers"]["groq"]) == {"configured", "circuit"}


def test_health_reports_open_circuit_as_degraded():
    llm = llm_with("k", "k")
    for _ in range(3):
        llm.breakers["groq"].failure()
    assert client_for(llm).get("/api/orbit/health").json()["status"] == "degraded"


def test_status_requires_a_signed_in_user():
    assert client_for(llm_with("k", "k")).get("/api/orbit/status").status_code == 401


def test_status_with_user_includes_usage_and_deep_check():
    from app.core.dependencies import current_user
    app.dependency_overrides[current_user] = lambda: ({"id": "u1", "email": "a@b.c"}, None)
    c = client_for(llm_with("k", "k"))
    body = c.get("/api/orbit/status?deep=true").json()
    assert body["providers"]["groq"]["model_available"] is True
    assert body["providers"]["zai"]["model_available"] is False  # stub lists only groq-model
    assert body["routing"]["IN"] == ["groq", "zai"]


def test_existing_routes_still_registered():
    paths = {getattr(r, "path", None) for r in app.router.routes}
    assert "/api/v1/plan/stream" in paths or any("plan" in str(p) for p in paths)


def test_orbit_routes_are_covered_by_the_global_rate_limiter(monkeypatch):
    import app.main as main
    from app.core.ratelimit import SlidingWindowLimiter

    monkeypatch.setattr(main, "api_limiter", SlidingWindowLimiter(2, 60))
    c = client_for(llm_with("k", "k"))
    codes = [c.get("/api/orbit/health").status_code for _ in range(4)]
    assert codes[:2] == [200, 200] and codes[2:] == [429, 429]
