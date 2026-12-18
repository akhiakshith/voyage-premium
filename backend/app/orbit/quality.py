from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from urllib.parse import urlparse

# Authority of a *source*, never of an AI answer. Set by people when a source is
# registered (orbit_sources.authority), not guessed by a model.
AUTHORITY_WEIGHT = {"official": 1.0, "reference": 0.7, "commercial": 0.5, "community": 0.35, "ai": 0.0, "unknown": 0.2}
HALF_LIFE_DAYS = {"destination": 365, "place": 270, "accommodation": 90, "activity": 120, "event": 14, "route": 180}


@dataclass(frozen=True)
class Evidence:
    source_url: str | None
    authority: str                 # key of AUTHORITY_WEIGHT
    field: str
    value: object
    retrieved_at: datetime | None = None
    snippet: str | None = None

    @property
    def domain(self) -> str:
        if not self.source_url:
            return ""
        host = (urlparse(self.source_url).hostname or "").lower()
        return host[4:] if host.startswith("www.") else host


@dataclass
class FieldVerification:
    field: str
    status: str                    # official | corroborated | single_source | ai_inferred | unverified | conflicting
    value: object | None
    conflict: bool
    evidence_count: int
    independent_sources: int
    basis: str


def _same(a, b) -> bool:
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        return math.isclose(a, b, rel_tol=0.10)  # prices drift; 10% counts as agreement
    return re.sub(r"\W+", " ", str(a).lower()).strip() == re.sub(r"\W+", " ", str(b).lower()).strip()


def verify_field(field_name: str, evidence: list[Evidence]) -> FieldVerification:
    """Classify one field from its evidence. Fully rule-based: no model confidence is used.

    official      at least one official source states it (other disagreeing sources set `conflict`)
    corroborated  two or more independent domains agree
    single_source exactly one non-AI source
    ai_inferred   only AI evidence exists
    unverified    no evidence
    conflicting   non-AI sources disagree and nothing official settles it
    """
    ev = [e for e in evidence if e.field == field_name and e.value not in (None, "")]
    if not ev:
        return FieldVerification(field_name, "unverified", None, False, 0, 0, "no evidence")
    human = [e for e in ev if e.authority != "ai"]
    if not human:
        return FieldVerification(field_name, "ai_inferred", ev[0].value, False, len(ev), 0, "only AI-generated evidence")
    official = [e for e in human if e.authority == "official"]
    anchor = official[0] if official else max(human, key=lambda e: AUTHORITY_WEIGHT.get(e.authority, 0.2))
    agreeing = [e for e in human if _same(e.value, anchor.value)]
    conflict = len(agreeing) != len(human)
    domains = {e.domain or f"anon-{i}" for i, e in enumerate(agreeing)}
    if official:
        return FieldVerification(field_name, "official", anchor.value, conflict, len(ev), len(domains),
                                 "stated by an official source" + ("; other sources disagree" if conflict else ""))
    if conflict and len(agreeing) * 2 <= len(human):
        return FieldVerification(field_name, "conflicting", anchor.value, True, len(ev), len(domains), "sources disagree")
    if len(domains) >= 2:
        return FieldVerification(field_name, "corroborated", anchor.value, conflict, len(ev), len(domains),
                                 f"{len(domains)} independent sources agree")
    return FieldVerification(field_name, "single_source", anchor.value, conflict, len(ev), len(domains), "one source")


@dataclass
class QualityScores:
    completeness: float
    freshness: float | None
    source_credibility: float
    missing_fields: list[str]
    missing_count: int
    evidence_count: int
    conflict: bool
    verification: dict[str, str] = field(default_factory=dict)
    overall: float = 0.0
    basis: str = ("overall = 0.4*completeness + 0.3*freshness + 0.3*source_credibility; "
                  "derived only from filled fields, evidence timestamps and registered source authority")


def freshness_score(last_verified: datetime | None, entity_type: str, now: datetime | None = None) -> float | None:
    """Exponential decay: 1.0 when verified now, 0.5 after one half-life for the entity type.
    None (not 0) when there is no verification date, because 'unknown' is not 'stale'."""
    if last_verified is None:
        return None
    now = now or datetime.now(timezone.utc)
    if last_verified.tzinfo is None:
        last_verified = last_verified.replace(tzinfo=timezone.utc)
    age_days = max(0.0, (now - last_verified).total_seconds() / 86400)
    return round(0.5 ** (age_days / HALF_LIFE_DAYS.get(entity_type, 180)), 4)


def score_record(record: dict, required: list[str], evidence: list[Evidence], entity_type: str,
                 now: datetime | None = None) -> QualityScores:
    filled = [f for f in required if record.get(f) not in (None, "", [], {})]
    missing = [f for f in required if f not in filled]
    completeness = round(len(filled) / len(required), 4) if required else 1.0
    stamps = [e.retrieved_at for e in evidence if e.retrieved_at and e.authority != "ai"]
    fresh = freshness_score(max(stamps), entity_type, now) if stamps else None
    human = [e for e in evidence if e.authority != "ai"]
    credibility = round(max((AUTHORITY_WEIGHT.get(e.authority, 0.2) for e in human), default=0.0), 4)
    verification = {f: verify_field(f, evidence).status for f in required}
    conflict = any(verify_field(f, evidence).conflict for f in required)
    overall = round(0.4 * completeness + 0.3 * (fresh or 0.0) + 0.3 * credibility, 4)
    return QualityScores(completeness, fresh, credibility, missing, len(missing), len(evidence), conflict, verification, overall)
