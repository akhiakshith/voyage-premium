from __future__ import annotations

from dataclasses import dataclass, field

# Normalised error kinds. Every provider failure is mapped onto one of these so
# the router never has to know a vendor's error format.
KINDS = (
    "not_configured",
    "auth",          # bad or missing key
    "rate_limit",    # per-minute limit; worth retrying after a pause
    "quota",         # daily / credit exhaustion; retrying now is pointless
    "timeout",
    "unavailable",   # 5xx or network failure
    "bad_request",   # our payload was rejected
    "invalid_json",  # the model answered, but not with parseable JSON
)


class ProviderError(Exception):
    def __init__(self, provider: str, kind: str, message: str, *, status: int | None = None,
                 retry_after: float | None = None):
        assert kind in KINDS, kind
        super().__init__(f"{provider}: {kind}: {message}")
        self.provider = provider
        self.kind = kind
        self.status = status
        self.retry_after = retry_after

    @property
    def retryable(self) -> bool:
        return self.kind in ("rate_limit", "timeout", "unavailable", "invalid_json")

    @property
    def counts_against_breaker(self) -> bool:
        # A malformed answer or our own bad payload says nothing about provider health.
        return self.kind in ("rate_limit", "quota", "timeout", "unavailable", "auth")


class AllProvidersFailed(Exception):
    def __init__(self, errors: list[ProviderError]):
        super().__init__("; ".join(str(e) for e in errors) or "no provider is configured")
        self.errors = errors


@dataclass(frozen=True)
class ProviderConfig:
    name: str
    base_url: str
    api_key: str | None
    model: str
    timeout_s: float = 45.0
    max_attempts: int = 2          # attempts per call, including the first
    backoff_s: float = 1.0
    max_retry_after_s: float = 8.0  # never sleep longer than this for a Retry-After
    extra_payload: dict = field(default_factory=dict)

    @property
    def configured(self) -> bool:
        return bool(self.api_key)


@dataclass
class LLMResult:
    data: dict
    provider: str
    model: str
    latency_ms: int
    attempts: int
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    cached: bool = False
