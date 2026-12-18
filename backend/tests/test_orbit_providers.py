import asyncio
import json

import httpx
import pytest

from app.orbit.cache import TTLCache
from app.orbit.geo import resolve_region
from app.orbit.providers.breaker import CircuitBreaker
from app.orbit.providers.json_utils import parse_json_object
from app.orbit.providers.openai_compat import OpenAICompatProvider
from app.orbit.providers.types import AllProvidersFailed, ProviderConfig, ProviderError
from app.orbit.router import OrbitLLM, default_configs


def cfg(name="groq", key="k", **kw):
    return ProviderConfig(name=name, base_url=f"https://{name}.test/v1", api_key=key, model=f"{name}-model",
                          backoff_s=0, **kw)


def ok_body(content='{"a": 1}', model="m"):
    return {"model": model, "choices": [{"message": {"content": content}}],
            "usage": {"prompt_tokens": 11, "completion_tokens": 7}}


def provider(handler, **kw):
    sleeps = []

    async def fake_sleep(s):
        sleeps.append(s)

    p = OpenAICompatProvider(cfg(**kw), transport=httpx.MockTransport(handler), sleep=fake_sleep)
    p.sleeps = sleeps
    return p


def run(coro):
    return asyncio.run(coro)


# ---- JSON handling ----------------------------------------------------------

@pytest.mark.parametrize("text,expected", [
    ('{"a": 1}', {"a": 1}),
    ('```json\n{"a": 1}\n```', {"a": 1}),
    ('Sure! Here you go: {"a": {"b": "}"}} hope it helps', {"a": {"b": "}"}}),
])
def test_parse_json_object_accepts_common_wrappers(text, expected):
    assert parse_json_object(text) == expected


@pytest.mark.parametrize("text", ["", "no json here", '{"a": 1', "[1, 2]", '"str"'])
def test_parse_json_object_rejects_instead_of_repairing(text):
    with pytest.raises(ValueError):
        parse_json_object(text)


# ---- adapter over real HTTP code path --------------------------------------

def test_adapter_success_sends_auth_and_parses_usage():
    seen = {}

    def handler(req: httpx.Request):
        seen["auth"] = req.headers["authorization"]
        seen["url"] = str(req.url)
        seen["body"] = json.loads(req.content)
        return httpx.Response(200, json=ok_body())

    r = run(provider(handler).complete_json("sys", "usr"))
    assert r.data == {"a": 1} and r.provider == "groq" and r.attempts == 1
    assert (r.prompt_tokens, r.completion_tokens) == (11, 7)
    assert seen["auth"] == "Bearer k" and seen["url"] == "https://groq.test/v1/chat/completions"
    assert seen["body"]["response_format"] == {"type": "json_object"}


def test_adapter_retries_rate_limit_honouring_retry_after_then_succeeds():
    calls = []

    def handler(req):
        calls.append(1)
        if len(calls) == 1:
            return httpx.Response(429, headers={"retry-after": "3"}, text="slow down")
        return httpx.Response(200, json=ok_body())

    p = provider(handler)
    assert run(p.complete_json("s", "u")).attempts == 2
    assert p.sleeps == [3.0]


def test_adapter_caps_retry_after():
    def handler(req):
        return httpx.Response(429, headers={"retry-after": "9999"}, text="slow")

    p = provider(handler, max_attempts=2)
    with pytest.raises(ProviderError) as e:
        run(p.complete_json("s", "u"))
    assert e.value.kind == "rate_limit" and p.sleeps == [p.config.max_retry_after_s]


def test_adapter_quota_exhaustion_is_not_retried():
    calls = []

    def handler(req):
        calls.append(1)
        return httpx.Response(429, text='{"error": "You exceeded your current quota"}')

    with pytest.raises(ProviderError) as e:
        run(provider(handler).complete_json("s", "u"))
    assert e.value.kind == "quota" and len(calls) == 1


@pytest.mark.parametrize("status,kind", [(401, "auth"), (403, "auth"), (400, "bad_request"), (402, "quota"), (503, "unavailable")])
def test_adapter_error_normalisation(status, kind):
    with pytest.raises(ProviderError) as e:
        run(provider(lambda r: httpx.Response(status, text="x"), max_attempts=1).complete_json("s", "u"))
    assert e.value.kind == kind


def test_adapter_invalid_json_is_retried_once_then_reported():
    calls = []

    def handler(req):
        calls.append(1)
        return httpx.Response(200, json=ok_body("this is not json"))

    with pytest.raises(ProviderError) as e:
        run(provider(handler).complete_json("s", "u"))
    assert e.value.kind == "invalid_json" and len(calls) == 2


def test_adapter_timeout_and_connection_errors():
    def boom(req):
        raise httpx.ReadTimeout("slow", request=req)

    with pytest.raises(ProviderError) as e:
        run(provider(boom, max_attempts=1).complete_json("s", "u"))
    assert e.value.kind == "timeout"

    def down(req):
        raise httpx.ConnectError("nope", request=req)

    with pytest.raises(ProviderError) as e:
        run(provider(down, max_attempts=1).complete_json("s", "u"))
    assert e.value.kind == "unavailable"


def test_adapter_not_configured_makes_no_request():
    def handler(req):
        raise AssertionError("must not call the network without a key")

    with pytest.raises(ProviderError) as e:
        run(provider(handler, key=None).complete_json("s", "u"))
    assert e.value.kind == "not_configured"


def test_error_messages_never_contain_the_api_key():
    secret = "sk-very-secret-123"
    with pytest.raises(ProviderError) as e:
        run(provider(lambda r: httpx.Response(401, text=f"bad key {secret}"), key=secret, max_attempts=1).complete_json("s", "u"))
    assert secret not in str(e.value)


def test_list_models():
    p = provider(lambda r: httpx.Response(200, json={"data": [{"id": "groq-model"}, {"id": "other"}]}))
    assert run(p.list_models()) == ["groq-model", "other"]


# ---- geography routing ------------------------------------------------------

@pytest.mark.parametrize("dest,country,region", [
    ("Goa", None, "IN"), ("Jaipur, Rajasthan", None, "IN"), ("Kyoto, Japan", None, "ROW"),
    ("Manali", None, "IN"), ("Paris", None, "ROW"), ("Goa Velha, Portugal", "Portugal", "ROW"),
    ("somewhere", "India", "IN"), ("somewhere", "IN", "IN"), ("Reykjavik", "Iceland", "ROW"),
    ("", None, "ROW"), ("Indiana, USA", None, "ROW"), ("Bangalore", None, "IN"), ("Hampi", None, "IN"),
])
def test_resolve_region(dest, country, region):
    assert resolve_region(dest, country)[0] == region


def test_explicit_country_beats_destination_text():
    assert resolve_region("Goa", "Portugal")[0] == "ROW"


def test_default_configs_read_env_and_never_hardcode_keys():
    c = default_configs({"GROQ_API_KEY": " g ", "ZAI_MODEL": "glm-x"})
    assert c["groq"].api_key == "g" and c["zai"].api_key is None and c["zai"].model == "glm-x"
    assert not c["zai"].configured


# ---- router: primary, fallback, breaker ------------------------------------

def make_llm(groq_handler=None, zai_handler=None, **kw):
    provs = {}
    if groq_handler is not None:
        provs["groq"] = provider(groq_handler, name="groq", max_attempts=1)
    if zai_handler is not None:
        provs["zai"] = provider(zai_handler, name="zai", max_attempts=1)
    return OrbitLLM(provs, **kw)


def answer(tag):
    return lambda req: httpx.Response(200, json=ok_body(json.dumps({"from": tag}), model=tag))


def fail(status=503):
    return lambda req: httpx.Response(status, text="down")


def test_india_goes_to_groq_and_world_goes_to_zai():
    llm = make_llm(answer("groq"), answer("zai"))
    assert run(llm.complete_json("s", "u", destination="Goa")).data == {"from": "groq"}
    assert run(llm.complete_json("s", "u", destination="Lisbon")).data == {"from": "zai"}


def test_fallback_when_primary_fails_and_only_one_call_per_provider():
    calls = {"groq": 0, "zai": 0}

    def g(req):
        calls["groq"] += 1
        return httpx.Response(503, text="down")

    def z(req):
        calls["zai"] += 1
        return httpx.Response(200, json=ok_body('{"from": "zai"}'))

    llm = make_llm(g, z)
    r = run(llm.complete_json("s", "u", destination="Goa"))
    assert r.provider == "zai" and calls == {"groq": 1, "zai": 1}


def test_primary_success_never_calls_the_fallback():
    def z(req):
        raise AssertionError("fallback must not be called when primary succeeds")

    run(make_llm(answer("groq"), z).complete_json("s", "u", destination="Goa"))


def test_world_destination_falls_back_to_groq():
    r = run(make_llm(answer("groq"), fail()).complete_json("s", "u", destination="Rome"))
    assert r.provider == "groq"


def test_all_providers_failing_raises_with_every_error():
    with pytest.raises(AllProvidersFailed) as e:
        run(make_llm(fail(), fail(429)).complete_json("s", "u", destination="Goa"))
    assert {x.provider for x in e.value.errors} == {"groq", "zai"}


def test_unconfigured_provider_is_skipped_without_a_request():
    provs = {"groq": provider(answer("groq"), name="groq"), "zai": provider(lambda r: 1 / 0, name="zai", key=None)}
    r = run(OrbitLLM(provs).complete_json("s", "u", destination="Paris"))
    assert r.provider == "groq"


def test_no_provider_configured_raises():
    provs = {"groq": provider(answer("g"), name="groq", key=None), "zai": provider(answer("z"), name="zai", key=None)}
    with pytest.raises(AllProvidersFailed):
        run(OrbitLLM(provs).complete_json("s", "u", destination="Goa"))


def test_circuit_breaker_opens_skips_then_half_open_recovers():
    now = [0.0]
    breakers = {n: CircuitBreaker(threshold=2, cooldown_s=30, clock=lambda: now[0]) for n in ("groq", "zai")}
    groq_calls = []
    healthy = [False]

    def g(req):
        groq_calls.append(1)
        return httpx.Response(200, json=ok_body('{"from": "groq"}')) if healthy[0] else httpx.Response(503, text="x")

    llm = make_llm(g, answer("zai"), breakers=breakers)
    run(llm.complete_json("s", "u", destination="Goa"))
    run(llm.complete_json("s", "u", destination="Goa"))
    assert breakers["groq"].state == "open" and len(groq_calls) == 2
    run(llm.complete_json("s", "u", destination="Goa"))
    assert len(groq_calls) == 2, "open circuit must skip the provider"
    now[0] = 31
    healthy[0] = True
    assert run(llm.complete_json("s", "u", destination="Goa")).provider == "groq"
    assert breakers["groq"].state == "closed"


def test_bad_request_does_not_trip_the_breaker():
    llm = make_llm(fail(400), answer("zai"))
    for _ in range(5):
        run(llm.complete_json("s", "u", destination="Goa"))
    assert llm.breakers["groq"].state == "closed"


def test_usage_tracking_counts_ok_fail_tokens_and_error_kinds():
    llm = make_llm(fail(), answer("zai"))
    run(llm.complete_json("s", "u", destination="Goa"))
    g, z = llm.usage.snapshot("groq"), llm.usage.snapshot("zai")
    assert g["failed"] == 1 and g["errors"] == {"unavailable": 1}
    assert z["ok"] == 1 and z["prompt_tokens"] == 11 and z["completion_tokens"] == 7


def test_cache_prevents_a_second_provider_call():
    calls = []

    def z(req):
        calls.append(1)
        return httpx.Response(200, json=ok_body('{"x": 1}'))

    llm = make_llm(None, z, cache=TTLCache())
    a = run(llm.complete_json("s", "u", destination="Paris"))
    b = run(llm.complete_json("s", "u", destination="Paris"))
    assert len(calls) == 1 and not a.cached and b.cached and b.data == a.data


def test_cache_expires():
    now = [0.0]
    c = TTLCache(ttl_s=10, clock=lambda: now[0])
    c.set("k", 1)
    assert c.get("k") == 1
    now[0] = 11
    assert c.get("k") is None


def test_complete_many_is_concurrent_bounded_and_isolates_failures():
    state = {"now": 0, "peak": 0}

    class Slow(OpenAICompatProvider):
        async def complete_json(self, system, user, **kw):
            if "boom" in user:
                raise ProviderError("zai", "unavailable", "x")
            state["now"] += 1
            state["peak"] = max(state["peak"], state["now"])
            await asyncio.sleep(0.02)
            state["now"] -= 1
            from app.orbit.providers.types import LLMResult
            return LLMResult({"u": user}, "zai", "m", 1, 1)

    llm = OrbitLLM({"zai": Slow(cfg("zai")), "groq": Slow(cfg("groq", key=None))}, max_concurrency=2)
    tasks = [{"system": "s", "user": f"t{i}", "destination": "Paris"} for i in range(6)] + \
            [{"system": "s", "user": "boom", "destination": "Paris"}]
    out = run(llm.complete_many(tasks))
    assert state["peak"] == 2, "concurrency must be bounded by max_concurrency"
    assert sum(1 for o in out if isinstance(o, AllProvidersFailed)) == 1
    assert [o.data["u"] for o in out[:6]] == [f"t{i}" for i in range(6)]


def test_health_reports_config_and_deep_model_check_without_leaking_keys():
    def g(req):
        return httpx.Response(200, json={"data": [{"id": "groq-model"}]})

    provs = {"groq": provider(g, name="groq", key="SECRETKEY"), "zai": provider(g, name="zai", key=None)}
    out = run(OrbitLLM(provs).health(deep=True))
    assert out["groq"]["model_available"] is True and out["zai"]["configured"] is False
    assert "SECRETKEY" not in json.dumps(out)


def test_unconfigured_provider_is_not_counted_as_a_failed_request():
    provs = {"groq": provider(answer("groq"), name="groq"), "zai": provider(lambda r: 1 / 0, name="zai", key=None)}
    llm = OrbitLLM(provs)
    run(llm.complete_json("s", "u", destination="Goa"))     # groq primary, zai never touched
    run(llm.complete_json("s", "u", destination="Paris"))   # zai primary but unconfigured -> skipped
    assert llm.usage.snapshot("zai")["requests"] == 0
    assert llm.breakers["zai"].failures == 0
