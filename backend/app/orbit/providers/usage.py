from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from typing import Callable


class UsageTracker:
    """In-memory per-provider counters, bucketed by UTC day.

    In-memory on purpose: on a free single-instance deploy this is enough to see
    quota pressure, and it resets on restart. Durable usage history is a roadmap
    item, not something to pretend exists.
    """

    def __init__(self, now: Callable[[], datetime] = lambda: datetime.now(timezone.utc)):
        self._now = now
        self._d: dict[tuple[str, str], dict[str, int]] = defaultdict(
            lambda: {"requests": 0, "ok": 0, "failed": 0, "prompt_tokens": 0, "completion_tokens": 0, "cache_hits": 0}
        )
        self._errors: dict[tuple[str, str], dict[str, int]] = defaultdict(lambda: defaultdict(int))

    def _key(self, provider: str):
        return (provider, self._now().strftime("%Y-%m-%d"))

    def ok(self, provider: str, prompt: int | None, completion: int | None) -> None:
        row = self._d[self._key(provider)]
        row["requests"] += 1
        row["ok"] += 1
        row["prompt_tokens"] += prompt or 0
        row["completion_tokens"] += completion or 0

    def fail(self, provider: str, kind: str) -> None:
        row = self._d[self._key(provider)]
        row["requests"] += 1
        row["failed"] += 1
        self._errors[self._key(provider)][kind] += 1

    def cache_hit(self, provider: str) -> None:
        self._d[self._key(provider)]["cache_hits"] += 1

    def snapshot(self, provider: str) -> dict:
        k = self._key(provider)
        return {"day_utc": k[1], **self._d[k], "errors": dict(self._errors[k])}
