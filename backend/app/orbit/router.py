from __future__ import annotations

import asyncio
import logging
import os

from .cache import TTLCache
from .geo import resolve_region
from .providers.breaker import CircuitBreaker
from .providers.openai_compat import OpenAICompatProvider
from .providers.types import AllProvidersFailed, LLMResult, ProviderConfig, ProviderError
from .providers.usage import UsageTracker

log = logging.getLogger("orbit.llm")

# Routing table: destination region -> provider order. First is primary, second is fallback.
ROUTING = {"IN": ("groq", "zai"), "ROW": ("zai", "groq")}


def default_configs(env: dict | None = None) -> dict[str, ProviderConfig]:
    """Provider settings from the environment. Model names are configuration, not
    constants, because free-tier model lineups change; /api/orbit/health can check them."""
    e = os.environ if env is None else env
    return {
        "groq": ProviderConfig(
            name="groq",
            base_url=e.get("GROQ_BASE_URL", "https://api.groq.com/openai/v1"),
            api_key=(e.get("GROQ_API_KEY") or "").strip() or None,
            model=e.get("GROQ_MODEL", "llama-3.3-70b-versatile"),
            timeout_s=float(e.get("ORBIT_LLM_TIMEOUT_S", "45")),
        ),
        "zai": ProviderConfig(
            name="zai",
            base_url=e.get("ZAI_BASE_URL", "https://api.z.ai/api/paas/v4"),
            api_key=(e.get("ZAI_API_KEY") or "").strip() or None,
            model=e.get("ZAI_MODEL", "glm-4.7-flash"),
            timeout_s=float(e.get("ORBIT_LLM_TIMEOUT_S", "45")),
        ),
    }


class OrbitLLM:
    """Geography-routed JSON completions with sequential fallback.

    * Primary provider comes from the destination's region; the other is the fallback.
    * Providers are tried one after another, never both at once (no duplicate spend).
    * An open circuit breaker skips a provider; unconfigured providers are skipped.
    * If every provider fails, AllProvidersFailed is raised so the caller can fall back
      to deterministic processing or cached data. ORBIT never invents an answer.
    """

    def __init__(self, providers: dict[str, OpenAICompatProvider], *, breakers: dict[str, CircuitBreaker] | None = None,
                 usage: UsageTracker | None = None, cache: TTLCache | None = None, max_concurrency: int = 3):
        self.providers = providers
        self.breakers = breakers or {n: CircuitBreaker() for n in providers}
        self.usage = usage or UsageTracker()
        self.cache = cache
        self._sem = asyncio.Semaphore(max_concurrency)

    @classmethod
    def from_env(cls, env: dict | None = None, **kw) -> "OrbitLLM":
        return cls({n: OpenAICompatProvider(c) for n, c in default_configs(env).items()}, cache=TTLCache(), **kw)

    def order_for(self, destination: str | None, country: str | None) -> tuple[list[str], str, str]:
        region, reason = resolve_region(destination, country)
        return list(ROUTING[region]), region, reason

    async def complete_json(self, system: str, user: str, *, destination: str | None = None, country: str | None = None,
                            max_tokens: int = 2000, temperature: float = 0.2, use_cache: bool = True) -> LLMResult:
        order, region, _ = self.order_for(destination, country)
        key = TTLCache.key(system, user, region, max_tokens, temperature) if (self.cache and use_cache) else None
        if key:
            hit = self.cache.get(key)
            if hit is not None:
                self.usage.cache_hit(hit.provider)
                return LLMResult(**{**hit.__dict__, "cached": True})

        errors: list[ProviderError] = []
        for name in order:
            provider, breaker = self.providers.get(name), self.breakers.get(name)
            if provider is None or not provider.config.configured:
                errors.append(ProviderError(name, "not_configured", "skipped"))
                continue
            if breaker and not breaker.allow():
                errors.append(ProviderError(name, "unavailable", "circuit open"))
                continue
            try:
                async with self._sem:
                    result = await provider.complete_json(system, user, max_tokens=max_tokens, temperature=temperature)
            except ProviderError as err:
                errors.append(err)
                self.usage.fail(name, err.kind)
                if breaker and err.counts_against_breaker:
                    breaker.failure()
                log.warning("orbit provider %s failed kind=%s status=%s", name, err.kind, err.status)
                continue
            if breaker:
                breaker.success()
            self.usage.ok(name, result.prompt_tokens, result.completion_tokens)
            if key:
                self.cache.set(key, result)
            return result
        raise AllProvidersFailed(errors)

    async def complete_many(self, tasks: list[dict]) -> list[LLMResult | AllProvidersFailed]:
        """Run independent tasks concurrently (bounded by the semaphore). One failing task
        never cancels the others; its slot holds the AllProvidersFailed instead."""
        async def one(t: dict):
            try:
                return await self.complete_json(**t)
            except AllProvidersFailed as exc:
                return exc
        return list(await asyncio.gather(*(one(t) for t in tasks)))

    async def health(self, deep: bool = False) -> dict:
        out = {}
        for name, p in self.providers.items():
            b = self.breakers.get(name)
            row = {
                "configured": p.config.configured,
                "model": p.config.model,
                "circuit": b.state if b else "closed",
                "usage_today": self.usage.snapshot(name),
            }
            if deep and p.config.configured:
                try:
                    models = await p.list_models()
                    row["model_available"] = p.config.model in models
                    row["deep_check"] = "ok" if row["model_available"] else "configured model not in provider's list"
                except ProviderError as err:
                    row["deep_check"] = f"failed: {err.kind}"
            out[name] = row
        return out
