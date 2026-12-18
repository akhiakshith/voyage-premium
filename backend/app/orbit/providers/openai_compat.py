from __future__ import annotations

import asyncio
import time
from typing import Callable

import httpx

from .json_utils import parse_json_object
from .types import LLMResult, ProviderConfig, ProviderError

_QUOTA_WORDS = ("quota", "daily limit", "insufficient", "balance", "exceeded your current", "per day", "credits")


class OpenAICompatProvider:
    """One adapter for any OpenAI-compatible chat-completions API (Groq, Z.AI).

    Vendors differ in models, limits and extras, not in wire format, so a single
    adapter with per-vendor configuration is the smaller and safer design.
    `transport` is injectable so tests exercise the real HTTP code path without a network.
    """

    def __init__(self, config: ProviderConfig, *, transport: httpx.AsyncBaseTransport | None = None,
                 sleep: Callable[[float], "asyncio.Future"] = asyncio.sleep):
        self.config = config
        self.name = config.name
        self._transport = transport
        self._sleep = sleep

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            transport=self._transport,
            timeout=httpx.Timeout(self.config.timeout_s, connect=min(5.0, self.config.timeout_s)),
        )

    def _headers(self) -> dict:
        return {"Authorization": f"Bearer {self.config.api_key}", "Content-Type": "application/json"}

    async def complete_json(self, system: str, user: str, *, max_tokens: int = 2000,
                            temperature: float = 0.2) -> LLMResult:
        if not self.config.configured:
            raise ProviderError(self.name, "not_configured", "API key is not set")
        payload = {
            "model": self.config.model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "response_format": {"type": "json_object"},
            "temperature": temperature,
            "max_tokens": max_tokens,
            **self.config.extra_payload,
        }
        url = self.config.base_url.rstrip("/") + "/chat/completions"
        started = time.monotonic()
        last: ProviderError | None = None
        for attempt in range(1, self.config.max_attempts + 1):
            try:
                result = await self._once(url, payload)
                result.attempts = attempt
                result.latency_ms = int((time.monotonic() - started) * 1000)
                return result
            except ProviderError as err:
                last = err
                if not err.retryable or attempt == self.config.max_attempts:
                    raise
                delay = err.retry_after if err.retry_after is not None else self.config.backoff_s * (2 ** (attempt - 1))
                await self._sleep(min(delay, self.config.max_retry_after_s))
        raise last  # pragma: no cover - loop always returns or raises

    async def _once(self, url: str, payload: dict) -> LLMResult:
        try:
            async with self._client() as client:
                resp = await client.post(url, headers=self._headers(), json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderError(self.name, "timeout", type(exc).__name__) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(self.name, "unavailable", type(exc).__name__) from exc

        if resp.status_code >= 400:
            raise self._error_for(resp)

        try:
            body = resp.json()
            content = body["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise ProviderError(self.name, "invalid_json", "unexpected response shape") from exc
        try:
            data = parse_json_object(content)
        except ValueError as exc:
            raise ProviderError(self.name, "invalid_json", str(exc)) from exc
        usage = body.get("usage") or {}
        return LLMResult(
            data=data, provider=self.name, model=body.get("model") or self.config.model,
            latency_ms=0, attempts=1,
            prompt_tokens=usage.get("prompt_tokens"), completion_tokens=usage.get("completion_tokens"),
        )

    def _error_for(self, resp: httpx.Response) -> ProviderError:
        status = resp.status_code
        text = (resp.text or "")[:400].lower()
        retry_after = None
        raw = resp.headers.get("retry-after")
        if raw:
            try:
                retry_after = float(raw)
            except ValueError:
                retry_after = None
        # Deliberately never include the request or auth header in the message.
        if status in (401, 403):
            return ProviderError(self.name, "auth", f"HTTP {status}", status=status)
        if status == 429:
            kind = "quota" if any(w in text for w in _QUOTA_WORDS) else "rate_limit"
            return ProviderError(self.name, kind, "HTTP 429", status=status, retry_after=retry_after)
        if status in (402,):
            return ProviderError(self.name, "quota", "HTTP 402", status=status)
        if status in (408,):
            return ProviderError(self.name, "timeout", "HTTP 408", status=status)
        if status >= 500:
            return ProviderError(self.name, "unavailable", f"HTTP {status}", status=status, retry_after=retry_after)
        return ProviderError(self.name, "bad_request", f"HTTP {status}", status=status)

    async def list_models(self) -> list[str]:
        """GET {base}/models. Documented for Groq; not assumed to exist for every vendor."""
        if not self.config.configured:
            raise ProviderError(self.name, "not_configured", "API key is not set")
        try:
            async with self._client() as client:
                resp = await client.get(self.config.base_url.rstrip("/") + "/models", headers=self._headers())
        except httpx.TimeoutException as exc:
            raise ProviderError(self.name, "timeout", type(exc).__name__) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(self.name, "unavailable", type(exc).__name__) from exc
        if resp.status_code >= 400:
            raise self._error_for(resp)
        try:
            return [m["id"] for m in resp.json()["data"]]
        except (ValueError, KeyError, TypeError) as exc:
            raise ProviderError(self.name, "invalid_json", "unexpected /models shape") from exc
