"""Tiny per-instance TTL cache for per-user read endpoints.

Entries are keyed by user id, so one user's cached data is never served to another.
Note: collaborators editing a shared trip do not invalidate the owner's entries;
the 30-second TTL bounds that staleness.
"""
import time
from typing import Any

TTL_SECONDS = 30
MAX_ENTRIES = 5_000

_cache: dict[str, tuple[float, Any]] = {}


def cached(key: str):
    value = _cache.get(key)
    if value and value[0] > time.time():
        return value[1]
    _cache.pop(key, None)
    return None


def cache_set(key: str, value: Any):
    now = time.time()
    if len(_cache) >= MAX_ENTRIES:
        for stale in [k for k, (expires, _) in _cache.items() if expires <= now]:
            del _cache[stale]
        if len(_cache) >= MAX_ENTRIES:
            _cache.clear()
    _cache[key] = (now + TTL_SECONDS, value)


def invalidate(*keys: str):
    for key in keys:
        _cache.pop(key, None)


def invalidate_prefix(prefix: str):
    for key in [k for k in _cache if k.startswith(prefix)]:
        del _cache[key]
