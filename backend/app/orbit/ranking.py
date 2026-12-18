from __future__ import annotations

from dataclasses import dataclass, field

DEFAULT_WEIGHTS = {"preference": 0.30, "budget": 0.25, "season": 0.20, "quality": 0.15, "freshness": 0.10}


@dataclass
class Constraints:
    """Hard filters: a candidate that fails one is excluded, however popular it is."""
    max_daily_budget: float | None = None
    travel_month: int | None = None
    min_quality: float | None = None
    required_tags: frozenset[str] = frozenset()
    max_distance_km: float | None = None
    strict_unknown: bool = False  # True: unknown budget/season data also excludes


@dataclass
class Ranked:
    id: str
    name: str
    score: float
    components: dict[str, float | None]
    explanation: str
    data_coverage: float
    flags: list[str] = field(default_factory=list)


def _hard_filter(c: dict, k: Constraints) -> list[str]:
    why = []
    cost = c.get("estimated_daily_cost")
    if k.max_daily_budget is not None:
        if cost is None:
            if k.strict_unknown:
                why.append("budget unknown")
        elif cost > k.max_daily_budget:
            why.append(f"estimated daily cost {cost:g} exceeds budget {k.max_daily_budget:g}")
    if k.travel_month and k.strict_unknown and not c.get("best_months"):
        why.append("no sourced best-months")
    if k.min_quality is not None and (c.get("quality") or 0) < k.min_quality:
        why.append(f"data quality {(c.get('quality') or 0):.2f} below {k.min_quality:g}")
    missing = k.required_tags - set(c.get("tags", ()))
    if missing:
        why.append("missing required tags: " + ", ".join(sorted(missing)))
    if k.max_distance_km is not None and c.get("distance_km") is not None and c["distance_km"] > k.max_distance_km:
        why.append(f"{c['distance_km']:g} km away exceeds {k.max_distance_km:g} km")
    return why


def _season_value(c: dict, k: Constraints) -> float | None:
    months = c.get("best_months")
    if not (k.travel_month and months):
        return None
    m = k.travel_month
    if m in months:
        return 1.0
    return 0.5 if any(((m - x + 6) % 12 - 6) in (-1, 1) for x in months) else 0.0


def _budget_value(c: dict, k: Constraints) -> float | None:
    cost = c.get("estimated_daily_cost")
    if k.max_daily_budget is None or cost is None:
        return None
    return round(min(1.0, 1.0 - 0.5 * (cost / k.max_daily_budget)) if cost <= k.max_daily_budget else 0.0, 4)


def rank(candidates: list[dict], constraints: Constraints, preferred_tags: frozenset[str] = frozenset(),
         weights: dict[str, float] | None = None) -> tuple[list[Ranked], list[tuple[str, list[str]]]]:
    """Return (ranked, excluded). Popularity is deliberately NOT a component: an AI model
    describing a place warmly, or a place being famous, must not outrank fit and evidence."""
    w = {**DEFAULT_WEIGHTS, **(weights or {})}
    ranked, excluded = [], []
    for c in candidates:
        why = _hard_filter(c, constraints)
        if why:
            excluded.append((c.get("name", "?"), why))
            continue
        pref = None
        if preferred_tags:
            pref = round(len(preferred_tags & set(c.get("tags", ()))) / len(preferred_tags), 4)
        comps = {
            "preference": pref,
            "budget": _budget_value(c, constraints),
            "season": _season_value(c, constraints),
            "quality": c.get("quality"),
            "freshness": c.get("freshness"),
        }
        # Applicable components are those the request asks about; unknown data in an applicable
        # component scores 0 and is reported, so missing evidence can never help a candidate.
        asked = {
            "preference": bool(preferred_tags), "budget": constraints.max_daily_budget is not None,
            "season": bool(constraints.travel_month), "quality": True, "freshness": True,
        }
        total_w = sum(w[n] for n, a in asked.items() if a)
        score = sum(w[n] * (comps[n] or 0.0) for n, a in asked.items() if a) / total_w if total_w else 0.0
        known = sum(w[n] for n, a in asked.items() if a and comps[n] is not None)
        coverage = round(known / total_w, 3) if total_w else 0.0
        flags = [f"{n} unknown" for n, a in asked.items() if a and comps[n] is None]
        parts = []
        if comps["preference"] is not None:
            parts.append(f"matches {int(comps['preference'] * len(preferred_tags))} of {len(preferred_tags)} preferences")
        if comps["budget"] is not None:
            parts.append("fits your budget")
        if comps["season"] is not None:
            parts.append({1.0: "in season for your dates", 0.5: "near season for your dates", 0.0: "out of season"}[comps["season"]])
        parts.append(f"data quality {c.get('quality') if c.get('quality') is not None else 'unknown'}")
        ranked.append(Ranked(str(c.get("id", c.get("name"))), c.get("name", "?"), round(score, 4), comps,
                             "Recommended because it " + ", ".join(parts) + ("." if parts else ""), coverage, flags))
    ranked.sort(key=lambda r: (-r.score, -r.data_coverage, r.name))
    return ranked, excluded
