# ORBIT feature engineering

Rule: **every feature declares its origin**: `sourced` (read from a record with registered evidence), `computed`
(deterministic function of listed inputs) or `inferred` (a model's opinion: display only, never used in ranking).
Where the data to compute something is missing, the feature is `None` with a note. It is never filled in.
Status: functions implemented and unit-tested with synthetic data. No real destination data has been processed yet.

## Verification (`quality.verify_field`), per field, from evidence
`official` (an official source states it; disagreement sets `conflict`) · `corroborated` (≥2 *independent domains* agree;
numbers within 10% count as agreeing) · `single_source` · `conflicting` (non-AI sources disagree, nothing official settles it) ·
`ai_inferred` (only AI evidence) · `unverified`. AI evidence can never corroborate or upgrade a human source. Source authority is
assigned when a source is registered, never by a model.

## Record quality (`quality.score_record`)
- `completeness` = filled required fields ÷ required fields.
- `freshness` = 0.5^(age ÷ half-life), from the newest non-AI evidence date. Half-lives in days: destination 365, place 270,
  accommodation 90, activity 120, event 14, route 180. `None` when no date exists ("unknown" is not "stale").
- `source_credibility` = highest authority weight among non-AI evidence (official 1.0, reference 0.7, commercial 0.5, community 0.35, unknown 0.2, AI 0).
- `overall` = 0.4·completeness + 0.3·freshness + 0.3·credibility (freshness counts 0 when unknown).
- Also: `missing_fields`, `missing_count`, `evidence_count`, `conflict`, per-field verification status.
These weights are a starting point chosen by judgement, not fitted to data.

## Duplicates (`dedupe`)
Same type required; different countries never match. Probability = max(sequence ratio, token Jaccard) of normalised names
(accents, case, punctuation, stopwords removed). Shared generic words ("hotel", "beach") are discounted so "Sunrise Hotel" ≠ "Moonrise Hotel".
Coordinates within 0.5 km add 0.15 *only when the distinctive name parts are identical*; more than 5 km apart multiplies by 0.2; no
coordinates multiplies by 0.85. Default duplicate threshold 0.8. A heuristic, not a trained model; the thresholds are untuned.

## Destination, temporal, geographic, activity features (`features`)
`season` (hemisphere by latitude; None in the tropics, where wet/dry needs climate data), `month_suitability` (1.0 in a *sourced* best-months
window, 0.5 one month either side with year wrap, 0.0 otherwise, None without a window), `price_band` (budget/mid/upper/luxury from per-day cost;
default INR thresholds 3,000 / 8,000 / 20,000 are configuration and a single currency), `duration_band`, haversine distance,
`nearest` points of interest, single-linkage `cluster` by radius, invalid coordinates (including 0,0) ignored.

## Ranking (`ranking.rank`)
Hard constraints exclude (and say why): over daily budget, below minimum quality, missing required tags, too far, and, in strict mode, unknown
budget/season. Remaining candidates score a weighted sum of preference match 0.30, budget fit 0.25, season 0.20, quality 0.15,
freshness 0.10 (configurable). A component the request asks about but the data cannot answer scores 0 and is reported in
`flags` and `data_coverage`, so missing evidence can never help a candidate. Popularity is not an input. Each result carries a
plain-language explanation. Weights are untuned. No machine learning is used, by design, until there is data and an evaluation.

## Not built
Embeddings / semantic search, review sentiment, historical-weather features, accommodation-to-attraction distance features at scale,
accessibility and connectivity scores.
