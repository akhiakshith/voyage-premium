from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from difflib import SequenceMatcher

from .geomath import haversine_km, valid_coords

_STOP = {"the", "a", "an", "of", "and", "de", "la", "le", "el", "by", "at", "in"}
_GENERIC = {"hotel", "resort", "hostel", "restaurant", "cafe", "cafes", "inn", "lodge", "villa", "guesthouse",
            "beach", "temple", "fort", "museum", "park", "national", "stay", "homestay", "palace"}


def normalize_name(name: str, *, drop_generic: bool = False) -> str:
    s = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    words = [w for w in s.split() if w not in _STOP and not (drop_generic and w in _GENERIC)]
    return " ".join(words)


def name_similarity(a: str, b: str) -> float:
    """0..1. Max of sequence ratio and token Jaccard, so word-order changes still match."""
    na, nb = normalize_name(a), normalize_name(b)
    if not na or not nb:
        return 0.0
    ta, tb = set(na.split()), set(nb.split())
    jac = len(ta & tb) / len(ta | tb)
    return max(SequenceMatcher(None, na, nb).ratio(), jac)


@dataclass(frozen=True)
class DuplicateMatch:
    existing_id: str
    probability: float
    reasons: tuple[str, ...]


def duplicate_probability(a: dict, b: dict, *, near_km: float = 0.5, far_km: float = 5.0) -> tuple[float, tuple[str, ...]]:
    """Heuristic probability that two records of the same type describe one real-world thing.

    It is a documented heuristic (see ORBIT_FEATURE_ENGINEERING.md), not a trained model:
    name similarity, adjusted by geographic distance when both have valid coordinates.
    """
    if a.get("type") != b.get("type"):
        return 0.0, ("different type",)
    sim = name_similarity(a.get("name", ""), b.get("name", ""))
    reasons = [f"name similarity {sim:.2f}"]
    # A shared generic word ("hotel") must not make two different places look alike.
    core_a, core_b = normalize_name(a.get("name", ""), drop_generic=True), normalize_name(b.get("name", ""), drop_generic=True)
    same_core = bool(core_a) and core_a == core_b
    if not same_core:
        sim = min(sim, name_similarity(core_a, core_b)) if core_a and core_b else sim * 0.5
    ca, cb = (a.get("lat"), a.get("lon")), (b.get("lat"), b.get("lon"))
    if valid_coords(*ca) and valid_coords(*cb):
        d = haversine_km(*ca, *cb)
        reasons.append(f"{d:.2f} km apart")
        if d <= near_km and same_core:  # proximity only confirms names that already match
            sim = min(1.0, sim + 0.15)
        elif d > far_km:
            sim *= 0.2  # same name 5+ km apart is usually a different place (e.g. two "Sunrise Cafe"s)
    else:
        reasons.append("no coordinates; name only")
        sim *= 0.85
    if a.get("country") and b.get("country") and normalize_name(a["country"]) != normalize_name(b["country"]):
        return 0.0, ("different country",)
    return round(sim, 3), tuple(reasons)


def find_duplicates(candidate: dict, existing: list[dict], *, threshold: float = 0.8) -> list[DuplicateMatch]:
    out = []
    for e in existing:
        p, why = duplicate_probability(candidate, e)
        if p >= threshold:
            out.append(DuplicateMatch(str(e.get("id")), p, why))
    return sorted(out, key=lambda m: -m.probability)
