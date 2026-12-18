from datetime import datetime, timedelta, timezone

import pytest

from app.orbit.dedupe import duplicate_probability, find_duplicates, name_similarity, normalize_name
from app.orbit.features import (cluster, destination_features, duration_band, month_suitability, nearest,
                                price_band, season_for)
from app.orbit.geomath import haversine_km, valid_coords
from app.orbit.quality import Evidence, freshness_score, score_record, verify_field
from app.orbit.ranking import Constraints, rank

NOW = datetime(2026, 12, 18, tzinfo=timezone.utc)


def ev(field, value, authority="reference", url="https://a.example/x", days_ago=1):
    return Evidence(url, authority, field, value, NOW - timedelta(days=days_ago))


# ---- geometry ---------------------------------------------------------------

def test_haversine_known_distance():
    # Delhi to Mumbai is ~1148 km great-circle.
    assert haversine_km(28.6139, 77.2090, 19.0760, 72.8777) == pytest.approx(1148, abs=8)
    assert haversine_km(10, 10, 10, 10) == 0


@pytest.mark.parametrize("lat,lon,ok", [(15, 74, True), (0, 0, False), (91, 0, False), (10, 181, False), (None, 5, False), ("1", 2, False)])
def test_valid_coords(lat, lon, ok):
    assert valid_coords(lat, lon) is ok


# ---- duplicates -------------------------------------------------------------

def test_normalize_name_strips_accents_case_and_stopwords():
    assert normalize_name("The Café de la Paix") == "cafe paix"


def test_same_place_different_spelling_is_a_likely_duplicate():
    a = {"type": "place", "name": "Baga Beach", "lat": 15.5553, "lon": 73.7517}
    b = {"type": "place", "name": "baga  beach!", "lat": 15.5555, "lon": 73.7519}
    assert duplicate_probability(a, b)[0] > 0.9


def test_same_name_far_apart_is_not_a_duplicate():
    a = {"type": "accommodation", "name": "Sunrise Cafe", "lat": 15.5, "lon": 73.7}
    b = {"type": "accommodation", "name": "Sunrise Cafe", "lat": 12.9, "lon": 77.6}
    assert duplicate_probability(a, b)[0] < 0.4


def test_generic_words_do_not_create_false_duplicates():
    a = {"type": "accommodation", "name": "Sunrise Hotel", "lat": 15.5, "lon": 73.7}
    b = {"type": "accommodation", "name": "Moonrise Hotel", "lat": 15.5001, "lon": 73.7001}
    assert duplicate_probability(a, b)[0] < 0.8


def test_different_type_or_country_never_duplicates():
    assert duplicate_probability({"type": "place", "name": "X"}, {"type": "activity", "name": "X"})[0] == 0
    assert duplicate_probability({"type": "place", "name": "Goa", "country": "India"}, {"type": "place", "name": "Goa", "country": "Portugal"})[0] == 0


def test_word_order_change_still_matches_and_find_duplicates_sorts():
    assert name_similarity("Fort Kochi Beach", "Beach Fort Kochi") > 0.9
    existing = [{"id": "1", "type": "place", "name": "Fort Kochi"}, {"id": "2", "type": "place", "name": "Fort Kochi Beach"},
                {"id": "3", "type": "place", "name": "Munnar"}]
    got = find_duplicates({"type": "place", "name": "Fort Kochi Beach"}, existing)
    assert [m.existing_id for m in got][0] == "2" and "3" not in [m.existing_id for m in got]


def test_missing_coordinates_lowers_but_does_not_zero_probability():
    p, why = duplicate_probability({"type": "place", "name": "Hampi"}, {"type": "place", "name": "Hampi"})
    assert 0.8 <= p < 1.0 and "no coordinates" in " ".join(why)


# ---- verification -----------------------------------------------------------

def test_no_evidence_is_unverified():
    assert verify_field("price", []).status == "unverified"


def test_only_ai_evidence_is_ai_inferred_never_verified():
    v = verify_field("price", [ev("price", 100, "ai"), ev("price", 100, "ai", url=None)])
    assert v.status == "ai_inferred" and v.independent_sources == 0


def test_single_source_vs_corroborated_needs_independent_domains():
    assert verify_field("p", [ev("p", 100)]).status == "single_source"
    same_domain = [ev("p", 100, url="https://a.example/1"), ev("p", 100, url="https://www.a.example/2")]
    assert verify_field("p", same_domain).status == "single_source", "two pages of one site are not independent"
    two = [ev("p", 100, url="https://a.example/1"), ev("p", 104, url="https://b.example/1")]
    assert verify_field("p", two).status == "corroborated"  # within 10%


def test_official_source_wins_and_flags_conflict():
    v = verify_field("p", [ev("p", 100, "official", "https://gov.example"), ev("p", 500, "commercial", "https://b.example")])
    assert v.status == "official" and v.value == 100 and v.conflict


def test_disagreeing_non_official_sources_are_conflicting():
    v = verify_field("p", [ev("p", 100, url="https://a.example"), ev("p", 900, url="https://b.example")])
    assert v.status == "conflicting" and v.conflict


def test_ai_evidence_cannot_corroborate_a_human_source():
    v = verify_field("p", [ev("p", 100), ev("p", 100, "ai", "https://ai.example")])
    assert v.status == "single_source"


def test_text_values_compare_ignoring_case_and_punctuation():
    v = verify_field("season", [ev("season", "Oct-Mar", url="https://a.example"), ev("season", "oct mar", url="https://b.example")])
    assert v.status == "corroborated"


# ---- quality scores ---------------------------------------------------------

def test_freshness_half_life_and_unknown():
    assert freshness_score(NOW, "accommodation", NOW) == 1.0
    assert freshness_score(NOW - timedelta(days=90), "accommodation", NOW) == pytest.approx(0.5, abs=1e-3)
    assert freshness_score(None, "accommodation", NOW) is None
    assert freshness_score(NOW - timedelta(days=14), "event", NOW) == pytest.approx(0.5, abs=1e-3)


def test_score_record_is_derived_from_evidence_not_model_confidence():
    rec = {"name": "Goa", "country": "India", "lat": 15.3, "lon": 74.0, "best_months": None}
    evidence = [ev("name", "Goa", "official", "https://tourism.example", 5), ev("country", "India", "reference")]
    q = score_record(rec, ["name", "country", "lat", "lon", "best_months"], evidence, "destination", NOW)
    assert q.completeness == 0.8 and q.missing_fields == ["best_months"] and q.missing_count == 1
    assert q.source_credibility == 1.0 and q.freshness == pytest.approx(0.5 ** (1 / 365), abs=1e-3)  # newest evidence is 1 day old
    assert q.verification["best_months"] == "unverified" and q.verification["name"] == "official"
    assert q.overall == pytest.approx(0.4 * 0.8 + 0.3 * q.freshness + 0.3 * 1.0, abs=1e-3)


def test_ai_only_record_has_zero_credibility_and_unknown_freshness():
    rec = {"name": "X"}
    q = score_record(rec, ["name"], [ev("name", "X", "ai")], "place", NOW)
    assert q.source_credibility == 0.0 and q.freshness is None and q.overall == pytest.approx(0.4)


# ---- feature engineering ----------------------------------------------------

@pytest.mark.parametrize("month,lat,expected", [(1, 48, "winter"), (7, 48, "summer"), (1, -34, "summer"), (4, 35, "spring"), (10, 28, "autumn")])
def test_season_by_hemisphere(month, lat, expected):
    assert season_for(month, lat).value == expected


def test_tropics_and_unknown_latitude_do_not_get_made_up_seasons():
    assert season_for(6, 10).value is None and "tropical" in season_for(6, 10).note
    assert season_for(6, None).value is None
    with pytest.raises(ValueError):
        season_for(13, 40)


def test_month_suitability_including_year_wrap():
    assert month_suitability([11, 12, 1, 2], 12).value == 1.0
    assert month_suitability([11, 12, 1, 2], 3).value == 0.5
    assert month_suitability([11, 12, 1, 2], 10).value == 0.5
    assert month_suitability([11, 12, 1, 2], 6).value == 0.0
    assert month_suitability(None, 6).value is None and month_suitability([], 6).value is None


def test_price_and_duration_bands():
    assert [price_band(x).value for x in (1000, 3000, 3001, 8001, 25000)] == ["budget", "budget", "mid", "upper", "luxury"]
    assert price_band(None).value is None
    assert [duration_band(m).value for m in (60, 200, 400, 2000, None)] == ["short", "half_day", "full_day", "multi_day", None]


def test_nearest_and_cluster_ignore_invalid_coordinates():
    pts = [{"name": "A", "lat": 15.50, "lon": 73.80}, {"name": "B", "lat": 15.51, "lon": 73.81},
           {"name": "C", "lat": 12.97, "lon": 77.59}, {"name": "Bad", "lat": 0, "lon": 0}]
    assert nearest({"lat": 15.50, "lon": 73.80}, pts, k=2)[0][0] == "A"
    assert all(n != "Bad" for n, _ in nearest({"lat": 15.5, "lon": 73.8}, pts, k=5))
    assert cluster(pts, 5) == [["A", "B"], ["C"]]
    assert nearest({"lat": None, "lon": None}, pts) == []


def test_destination_features_report_origin_and_missing_data_honestly():
    f = destination_features({"lat": 35.0, "lon": 135.7, "best_months": [3, 4, 10, 11], "estimated_daily_cost": 9000}, 4)
    assert f["season"].value == "spring" and f["month_suitability"].value == 1.0 and f["price_band"].value == "upper"
    assert f["season"].origin == "computed" and "best_months" in f["month_suitability"].inputs
    g = destination_features({}, 4)
    assert g["has_coordinates"].value is False and g["month_suitability"].value is None and g["price_band"].value is None
    assert g["recommended_days"].value is None


# ---- ranking ----------------------------------------------------------------

def cand(name, cost=None, months=None, tags=(), q=0.8, fresh=0.9, **kw):
    return {"id": name, "name": name, "estimated_daily_cost": cost, "best_months": months, "tags": list(tags),
            "quality": q, "freshness": fresh, **kw}


def test_over_budget_is_excluded_even_when_popular():
    out, excluded = rank([cand("Famous", 20000, popularity=1.0), cand("Cheap", 3000)], Constraints(max_daily_budget=5000))
    assert [r.name for r in out] == ["Cheap"] and excluded[0][0] == "Famous" and "exceeds budget" in excluded[0][1][0]


def test_better_fit_ranks_higher_and_explanation_states_the_reasons():
    cs = [cand("A", 4000, [12], ["beach", "family"]), cand("B", 4000, [6], ["beach"]), cand("C", 4000, [12], [])]
    out, _ = rank(cs, Constraints(max_daily_budget=5000, travel_month=12), frozenset({"beach", "family"}))
    assert [r.name for r in out] == ["A", "C", "B"] or [r.name for r in out][0] == "A"
    top = out[0]
    assert "matches 2 of 2 preferences" in top.explanation and "in season" in top.explanation and "fits your budget" in top.explanation


def test_unknown_data_never_helps_a_candidate_and_is_flagged():
    known = cand("Known", 4000, [12], ["beach"])
    unknown = cand("Unknown", None, None, ["beach"])
    out, _ = rank([unknown, known], Constraints(max_daily_budget=5000, travel_month=12), frozenset({"beach"}))
    assert out[0].name == "Known"
    u = next(r for r in out if r.name == "Unknown")
    assert "budget unknown" in u.flags and "season unknown" in u.flags and u.data_coverage < 1


def test_strict_unknown_excludes_instead_of_flagging():
    _, excluded = rank([cand("U", None, None)], Constraints(max_daily_budget=5000, travel_month=12, strict_unknown=True))
    assert excluded and "budget unknown" in excluded[0][1]


def test_min_quality_and_required_tags_and_distance_are_hard_filters():
    cs = [cand("Low", q=0.2), cand("NoTag", tags=["city"]), cand("Far", tags=["beach"], distance_km=900), cand("Good", tags=["beach"], distance_km=50)]
    out, excluded = rank(cs, Constraints(min_quality=0.5, required_tags=frozenset({"beach"}), max_distance_km=300))
    assert [r.name for r in out] == ["Good"] and {n for n, _ in excluded} == {"Low", "NoTag", "Far"}


def test_ranking_is_deterministic_on_ties():
    cs = [cand("B"), cand("A")]
    assert [r.name for r in rank(cs, Constraints())[0]] == ["A", "B"]


def test_custom_weights_change_the_order():
    cs = [cand("Pref", 5000, [1], ["x"], q=0.1), cand("Quality", 5000, [1], [], q=1.0)]
    k = Constraints(max_daily_budget=6000)
    assert rank(cs, k, frozenset({"x"}), {"preference": 5, "quality": 0.1})[0][0].name == "Pref"
    assert rank(cs, k, frozenset({"x"}), {"preference": 0.1, "quality": 5})[0][0].name == "Quality"
