from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from .geomath import haversine_km, valid_coords

# Every feature says where it came from. ORBIT never emits a score it cannot trace:
#   sourced   - read from a record whose evidence is registered
#   computed  - deterministic function of sourced inputs (listed in `inputs`)
#   inferred  - a model's opinion; kept for display only and excluded from ranking
ORIGINS = ("sourced", "computed", "inferred")


@dataclass(frozen=True)
class Feature:
    name: str
    value: object | None
    origin: str
    inputs: tuple[str, ...] = ()
    note: str | None = None

    def __post_init__(self):
        assert self.origin in ORIGINS


def season_for(month: int, lat: float | None) -> Feature:
    """Meteorological season by hemisphere. Within ~15 degrees of the equator seasons are
    wet/dry rather than the four-season model, which we cannot know from latitude, so we say so."""
    if not 1 <= month <= 12:
        raise ValueError("month must be 1..12")
    if lat is None:
        return Feature("season", None, "computed", ("month",), "latitude unknown")
    if abs(lat) < 15:
        return Feature("season", None, "computed", ("month", "lat"), "tropical: wet/dry pattern needs climate data")
    north = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"]
    s = north[month - 1]
    if lat < 0:
        s = {"winter": "summer", "summer": "winter", "spring": "autumn", "autumn": "spring"}[s]
    return Feature("season", s, "computed", ("month", "lat"))


def month_of(d: date | str) -> int:
    return d.month if isinstance(d, date) else int(str(d)[5:7])


def month_suitability(best_months: list[int] | None, travel_month: int) -> Feature:
    """1.0 inside the sourced best-months window, 0.5 one month either side, 0.0 otherwise.
    None when no sourced window exists (we do not guess)."""
    if not best_months:
        return Feature("month_suitability", None, "computed", ("best_months", "travel_month"), "no sourced best-months")
    if travel_month in best_months:
        v = 1.0
    elif any(((travel_month - m + 6) % 12 - 6) in (-1, 1) for m in best_months):
        v = 0.5
    else:
        v = 0.0
    return Feature("month_suitability", v, "computed", ("best_months", "travel_month"))


def price_band(amount: float | None, bands: tuple[float, float, float] = (3000, 8000, 20000)) -> Feature:
    """Per-day cost band in a *single currency* (INR by default): budget/mid/upper/luxury.
    Thresholds are configuration, shown in the feature note so they are never hidden."""
    if amount is None:
        return Feature("price_band", None, "computed", ("estimated_daily_cost",), "no cost data")
    names = ("budget", "mid", "upper", "luxury")
    idx = sum(amount > b for b in bands)
    return Feature("price_band", names[idx], "computed", ("estimated_daily_cost",), f"thresholds {bands}")


def duration_band(minutes: int | None) -> Feature:
    if minutes is None:
        return Feature("duration_band", None, "computed", ("duration_minutes",))
    band = "short" if minutes <= 90 else "half_day" if minutes <= 270 else "full_day" if minutes <= 600 else "multi_day"
    return Feature("duration_band", band, "computed", ("duration_minutes",))


def nearest(origin: dict, points: list[dict], k: int = 3, max_km: float | None = None) -> list[tuple[str, float]]:
    if not valid_coords(origin.get("lat"), origin.get("lon")):
        return []
    scored = [(p.get("name", "?"), haversine_km(origin["lat"], origin["lon"], p["lat"], p["lon"]))
              for p in points if valid_coords(p.get("lat"), p.get("lon"))]
    scored = [(n, round(d, 2)) for n, d in sorted(scored, key=lambda t: t[1]) if max_km is None or d <= max_km]
    return scored[:k]


def cluster(points: list[dict], radius_km: float) -> list[list[str]]:
    """Single-linkage clustering: points within radius_km of any member join its cluster."""
    pts = [p for p in points if valid_coords(p.get("lat"), p.get("lon"))]
    parent = list(range(len(pts)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i in range(len(pts)):
        for j in range(i + 1, len(pts)):
            if haversine_km(pts[i]["lat"], pts[i]["lon"], pts[j]["lat"], pts[j]["lon"]) <= radius_km:
                parent[find(i)] = find(j)
    groups: dict[int, list[str]] = {}
    for i, p in enumerate(pts):
        groups.setdefault(find(i), []).append(p.get("name", "?"))
    return sorted((sorted(g) for g in groups.values()), key=lambda g: (-len(g), g))


def destination_features(dest: dict, travel_month: int | None = None) -> dict[str, Feature]:
    """Features for one destination record. Keys with no supporting data come out as None-valued
    features with a note rather than being filled in."""
    f: dict[str, Feature] = {}
    lat, lon = dest.get("lat"), dest.get("lon")
    f["has_coordinates"] = Feature("has_coordinates", valid_coords(lat, lon), "computed", ("lat", "lon"))
    if travel_month:
        f["season"] = season_for(travel_month, lat if valid_coords(lat, lon) else None)
        f["month_suitability"] = month_suitability(dest.get("best_months"), travel_month)
    f["price_band"] = price_band(dest.get("estimated_daily_cost"))
    f["recommended_days"] = Feature("recommended_days", dest.get("recommended_days"), "sourced" if dest.get("recommended_days") else "computed",
                                    (), None if dest.get("recommended_days") else "no sourced value")
    return f
