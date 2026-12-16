# Planner evaluation

30 realistic trip requests (`briefs.json`) go through the real streaming planner, and every finished plan is checked automatically (`checks.py`). Use it before and after changing a prompt, a model or the planner code, to see whether plans got better or worse.

## Run it locally

Start the backend with a real `OPENROUTER_API_KEY`, and raise the per-visitor limit so the run isn't throttled by the API's own limiter:

```bash
# from the repository root
PLANNER_RATE_LIMIT_PER_HOUR=1000 backend/.venv/bin/uvicorn app.main:app --app-dir backend --env-file .env --port 8000
```

In a second terminal:

```bash
cd backend
.venv/bin/python -m evals.run --limit 5          # quick look: first five trips
.venv/bin/python -m evals.run                    # all 30
.venv/bin/python -m evals.run --only goa-couple-3d,kyoto-autumn-4d
.venv/bin/python -m evals.run --untested         # only trips a rate limit skipped last time
.venv/bin/python -m evals.run --rescore evals/results/<file>.json   # re-check saved plans, no model calls
```

The report is written to `evals/results/latest.md` (plus a timestamped `.json` with every plan). The folder is git-ignored.

**Model calls:** one run makes about 170 calls (one overview per trip plus one per day; the 30 trips add up to 138 days). OpenRouter's free models allow 50 requests per UTC day (1,000 once the account has bought 10 credits), 20 per minute, and failed calls count too. When OpenRouter refuses a call, the trip is marked **not tested** — it is left out of the pass rate — and after two refusals in a row the run stops calling the model. Continue the next day with `--untested`, or set `OPENROUTER_MODEL` to a paid model for full runs.

## What is checked

Hard checks — any failure fails the trip:

| Check | Fails when |
|---|---|
| day_count | number of days differs from the request |
| destination | title, destination and day locations don't name the place asked for |
| currency | plan uses a different currency |
| no_invented_bookings | flight or train numbers, booking codes, "already booked/confirmed" |
| arrival_respected | Day 1 has activities before a stated morning/afternoon/evening arrival |
| pins_near_destination | more than 10% of map pins (and more than one) are outside the trip's radius |

Soft checks — counted in the score:

| Check | Flags |
|---|---|
| activities_per_day | fewer than 2 or more than 6 activities (a light first or last day may have 1) |
| coordinates_present | under 70% of activities have map pins |
| costs_itemised | costs not written as plain numbers, or nights without a stay cost |
| budget_fit | itemised total (incl. 10% buffer) above 110% or below 35% of the budget; hard for `budget_strict` trips |
| departure_respected | last-day activities after a stated departure time |
| no_repeated_activities | the same activity on two different days |
| constraints_reflected | stated needs (vegetarian, wheelchair, kids, ryokan…) never mentioned |

## In GitHub

`.github/workflows/planner-eval.yml` runs the same thing on demand (Actions → Planner evaluation → Run workflow) and every Monday. Add `OPENROUTER_API_KEY` as a repository secret first; without it the job skips. The report appears on the run's summary page and the plans are attached as an artifact.

The checks themselves are unit-tested in `tests/test_eval_checks.py`, which runs in normal CI with no model calls.

## Adding a trip

Add an object to `briefs.json`: `request` is exactly what the frontend sends to `/api/v1/plan/stream`; `expect` holds `days`, `destination_any` (words, any of which must appear), `centre` `[lat, lng]` and `radius_km` for the pin check, and optionally `mentions` (lists of alternative words), `budget_strict` and `budget_tolerance`.
