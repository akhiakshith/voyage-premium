import pytest
from fastapi import HTTPException

import app.main as main
from app.core.ratelimit import SlidingWindowLimiter


def _sign_in(monkeypatch, user_id="user-1"):
    monkeypatch.setattr(main, "current_user", lambda authorization=None: ({"id": user_id, "email": "a@b.c"}, None))


def test_anonymous_requests_skip_the_user_limit(monkeypatch):
    monkeypatch.delenv("PLANNER_REQUIRE_AUTH", raising=False)
    main.optional_planner_auth(None)  # no error, no token needed


def test_signed_in_user_is_capped_per_day(monkeypatch):
    monkeypatch.delenv("PLANNER_REQUIRE_AUTH", raising=False)
    monkeypatch.setattr(main, "PLANNER_DAILY_LIMIT_PER_USER", 3)
    monkeypatch.setattr(main, "planner_user_limiter", SlidingWindowLimiter(3, 86400))
    _sign_in(monkeypatch)
    for _ in range(3):
        main.optional_planner_auth("Bearer token")
    with pytest.raises(HTTPException) as caught:
        main.optional_planner_auth("Bearer token")
    assert caught.value.status_code == 429
    assert "Retry-After" in caught.value.headers


def test_limit_is_per_user(monkeypatch):
    monkeypatch.delenv("PLANNER_REQUIRE_AUTH", raising=False)
    monkeypatch.setattr(main, "PLANNER_DAILY_LIMIT_PER_USER", 1)
    monkeypatch.setattr(main, "planner_user_limiter", SlidingWindowLimiter(1, 86400))
    _sign_in(monkeypatch, "a")
    main.optional_planner_auth("Bearer x")
    _sign_in(monkeypatch, "b")
    main.optional_planner_auth("Bearer y")  # a different user still has their allowance


def test_zero_turns_the_limit_off(monkeypatch):
    monkeypatch.delenv("PLANNER_REQUIRE_AUTH", raising=False)
    monkeypatch.setattr(main, "PLANNER_DAILY_LIMIT_PER_USER", 0)
    _sign_in(monkeypatch)
    for _ in range(100):
        main.optional_planner_auth("Bearer token")


def test_invalid_token_is_anonymous_unless_sign_in_is_required(monkeypatch):
    def reject(authorization=None):
        raise HTTPException(401, "bad token")

    monkeypatch.setattr(main, "current_user", reject)
    monkeypatch.delenv("PLANNER_REQUIRE_AUTH", raising=False)
    main.optional_planner_auth("Bearer nope")
    monkeypatch.setenv("PLANNER_REQUIRE_AUTH", "true")
    with pytest.raises(HTTPException) as caught:
        main.optional_planner_auth("Bearer nope")
    assert caught.value.status_code == 401
