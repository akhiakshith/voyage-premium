import time
from typing import Any


_cache: dict[str, tuple[float, Any]] = {}


def cached(key: str):
    value = _cache.get(key)
    if value and value[0] > time.time():
        return value[1]
    _cache.pop(key, None)
    return None


def cache_set(key: str, value: Any):
    _cache[key] = (time.time() + 30, value)


def invalidate(*keys: str):
    for key in keys:
        _cache.pop(key, None)
