"""In-process sliding-window rate limiting and trusted client identification.

This is per-instance state. It is adequate for a single Render instance; when the
API is scaled horizontally, move the buckets to Redis (redis is already in
requirements.txt) so limits are shared.
"""
from __future__ import annotations

import hmac
import os
import time
from collections import deque
from threading import Lock

from starlette.requests import Request

_MAX_KEYS = 50_000


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_seconds: float):
        self.limit = limit
        self.window = window_seconds
        self._buckets: dict[str, deque[float]] = {}
        self._lock = Lock()
        self._last_sweep = time.monotonic()

    def hit(self, key: str) -> tuple[bool, int]:
        """Record a request. Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        with self._lock:
            self._sweep(now)
            bucket = self._buckets.setdefault(key, deque())
            while bucket and now - bucket[0] >= self.window:
                bucket.popleft()
            if len(bucket) >= self.limit:
                return False, max(1, int(self.window - (now - bucket[0])) + 1)
            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def _sweep(self, now: float) -> None:
        # Drop idle clients so the dict cannot grow without bound.
        if now - self._last_sweep < self.window and len(self._buckets) < _MAX_KEYS:
            return
        self._last_sweep = now
        for key in [k for k, b in self._buckets.items() if not b or now - b[-1] >= self.window]:
            del self._buckets[key]
        if len(self._buckets) >= _MAX_KEYS:
            self._buckets.clear()


def client_key(request: Request) -> str:
    """Best-effort client identity for rate limiting.

    1. Requests relayed by the Next.js server carry the browser's IP in
       X-Voyage-Client-IP. It is trusted only when X-Voyage-Proxy-Secret matches
       VOYAGE_PROXY_SECRET, otherwise anyone could spoof it.
    2. With TRUST_PROXY_HEADERS=true (Render), the right-most X-Forwarded-For entry
       is the address Render's edge saw, which the client cannot forge.
    3. Otherwise the socket peer address.
    """
    secret = os.getenv("VOYAGE_PROXY_SECRET", "")
    supplied = request.headers.get("x-voyage-proxy-secret", "")
    forwarded_client = request.headers.get("x-voyage-client-ip", "").strip()
    if secret and supplied and forwarded_client and hmac.compare_digest(secret, supplied):
        return forwarded_client[:64]
    if os.getenv("TRUST_PROXY_HEADERS", "").lower() in {"1", "true", "yes"}:
        chain = [part.strip() for part in request.headers.get("x-forwarded-for", "").split(",") if part.strip()]
        if chain:
            return chain[-1][:64]
    return request.client.host if request.client else "unknown"
