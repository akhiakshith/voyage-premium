from __future__ import annotations

import hashlib
import json
import time
from typing import Any, Callable


class TTLCache:
    """Small bounded TTL cache for research results (free-tier quota is the scarce resource)."""

    def __init__(self, ttl_s: float = 6 * 3600, max_entries: int = 500, clock: Callable[[], float] = time.monotonic):
        self.ttl_s, self.max_entries, self._clock = ttl_s, max_entries, clock
        self._items: dict[str, tuple[float, Any]] = {}

    @staticmethod
    def key(*parts: Any) -> str:
        return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()

    def get(self, key: str):
        hit = self._items.get(key)
        if not hit:
            return None
        if self._clock() - hit[0] > self.ttl_s:
            self._items.pop(key, None)
            return None
        return hit[1]

    def set(self, key: str, value: Any) -> None:
        if len(self._items) >= self.max_entries:
            oldest = min(self._items, key=lambda k: self._items[k][0])
            self._items.pop(oldest, None)
        self._items[key] = (self._clock(), value)
