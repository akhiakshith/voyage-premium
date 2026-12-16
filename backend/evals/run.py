"""Run the planner evaluation.

Sends each brief in briefs.json through the real streaming planner
(POST /api/v1/plan/stream), scores the finished plan with evals/checks.py and
writes a JSON + Markdown report to evals/results/.

  # backend running locally with a real OPENROUTER_API_KEY:
  python -m evals.run                         # all 30 briefs
  python -m evals.run --only goa-couple-3d,kyoto-autumn-4d
  python -m evals.run --limit 5               # first five, for a quick look
  python -m evals.run --untested              # only the trips a rate limit skipped last time
  python -m evals.run --rescore evals/results/2026-12-16T21-00.json   # re-check saved plans, no model calls

Exit code 1 when fewer than --min-pass of the briefs pass (no hard failures),
so it can gate a CI job.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

from evals.checks import Brief, evaluate, itemised_total, score

HERE = Path(__file__).resolve().parent
RATE_LIMIT_WORDS = ("rate limit", "rate-limit", "too many", "429", "free-models-per-day")


def is_rate_limited(error: str) -> bool:
    return any(word in error.lower() for word in RATE_LIMIT_WORDS)


def load_briefs(only: list[str] | None, limit: int | None) -> list[Brief]:
    raw = json.loads((HERE / "briefs.json").read_text(encoding="utf-8"))
    briefs = [Brief(**item) for item in raw]
    if only:
        wanted = set(only)
        unknown = wanted - {b.id for b in briefs}
        if unknown:
            sys.exit(f"Unknown brief ids: {', '.join(sorted(unknown))}")
        briefs = [b for b in briefs if b.id in wanted]
    return briefs[:limit] if limit else briefs


async def generate(client: httpx.AsyncClient, base_url: str, brief: Brief, headers: dict) -> dict:
    """One streamed plan. Returns {"trip", "model", "error", "seconds"}."""
    started = time.monotonic()
    trip, model, error = None, "", ""
    partial_days = 0
    try:
        async with client.stream("POST", f"{base_url}/api/v1/plan/stream", json=brief.request, headers=headers) as response:
            if response.status_code != 200:
                body = (await response.aread()).decode("utf-8", "replace")[:300]
                return {"trip": None, "model": "", "error": f"HTTP {response.status_code}: {body}",
                        "seconds": time.monotonic() - started}
            async for line in response.aiter_lines():
                if not line.strip():
                    continue
                event = json.loads(line)
                kind = event.get("event")
                if kind == "overview":
                    model = event.get("model", "")
                elif kind == "day":
                    partial_days += 1
                elif kind == "complete":
                    trip, model = event["trip"], event.get("model", model)
                elif kind == "error":
                    error = event.get("message", "error")
    except (httpx.HTTPError, json.JSONDecodeError) as exc:
        error = f"{type(exc).__name__}: {exc}"
    if trip is None and not error:
        error = f"stream ended without a complete plan after {partial_days} days"
    return {"trip": trip, "model": model, "error": error, "seconds": time.monotonic() - started}


async def run_brief(client, base_url, brief, headers, retries, pause) -> dict:
    attempt = 0
    while True:
        outcome = await generate(client, base_url, brief, headers)
        # A provider rate limit says nothing about plan quality, and failed calls
        # still count against the free daily allowance: don't retry those.
        if outcome["trip"] is not None or not outcome["error"] or is_rate_limited(outcome["error"]) or attempt >= retries:
            break
        attempt += 1
        print(f"   retry {attempt}/{retries} for {brief.id} in {pause:.0f}s ({outcome['error'][:80]})", flush=True)
        await asyncio.sleep(pause)
    return score_outcome(brief, outcome, attempts=attempt + 1)


def score_outcome(brief: Brief, outcome: dict, attempts: int = 1) -> dict:
    trip = outcome.get("trip")
    if trip is None:
        error = outcome.get("error", "")
        return {"id": brief.id, "passed": False, "score": 0.0, "error": error,
                "status": "not_tested" if is_rate_limited(error) else "failed",
                "seconds": round(outcome.get("seconds", 0), 1), "model": outcome.get("model", ""),
                "attempts": attempts, "checks": [], "trip": None}
    results = evaluate(trip, brief)
    passed, value = score(results)
    return {
        "id": brief.id,
        "passed": passed,
        "score": round(value, 3),
        "error": "",
        "seconds": round(outcome.get("seconds", 0), 1),
        "model": outcome.get("model", ""),
        "attempts": attempts,
        "status": "passed" if passed else "failed",
        "itemised_total": itemised_total(trip)["total"],
        "checks": [r.__dict__ for r in results],
        "trip": trip,
    }


def summarise(rows: list[dict]) -> dict:
    not_tested = [r["id"] for r in rows if r.get("status") == "not_tested"]
    tested = [r for r in rows if r.get("status") != "not_tested"]
    total = len(tested)
    generated = [r for r in rows if r["trip"] is not None]
    check_names = [c["name"] for c in generated[0]["checks"]] if generated else []
    per_check = {}
    for name in check_names:
        results = [c for r in generated for c in r["checks"] if c["name"] == name]
        per_check[name] = {
            "passed": sum(c["passed"] for c in results),
            "of": len(results),
            "severity": results[0]["severity"] if results else "",
        }
    return {
        "briefs": total,
        "not_tested": not_tested,
        "generated": len(generated),
        "passed": sum(r["passed"] for r in tested),
        "pass_rate": round(sum(r["passed"] for r in tested) / total, 3) if total else 0,
        "mean_score": round(sum(r["score"] for r in generated) / len(generated), 3) if generated else 0,
        "median_seconds": sorted(r["seconds"] for r in generated)[len(generated) // 2] if generated else 0,
        "models": sorted({r["model"] for r in generated if r["model"]}),
        "per_check": per_check,
    }


def markdown(summary: dict, rows: list[dict], started: str) -> str:
    lines = [
        f"# Planner evaluation — {started}",
        "",
        f"**{summary['passed']}/{summary['briefs']} tested briefs passed** (no hard failures) · "
        f"{summary['generated']} generated · mean check score {summary['mean_score']:.0%} · "
        f"median {summary['median_seconds']:.0f}s per plan · model {', '.join(summary['models']) or 'unknown'}",
        "",
        *([f"Not tested (provider rate limit, not a quality result): {', '.join(summary['not_tested'])}", ""]
          if summary["not_tested"] else []),
        "## By check",
        "",
        "| Check | Type | Passed |",
        "|---|---|---|",
    ]
    for name, item in summary["per_check"].items():
        lines.append(f"| {name} | {item['severity']} | {item['passed']}/{item['of']} |")
    lines += ["", "## By brief", "", "| Brief | Result | Score | Time | Failed checks |", "|---|---|---|---|---|"]
    for r in rows:
        if r.get("status") == "not_tested":
            lines.append(f"| {r['id']} | – not tested | – | – | provider rate limit |")
            continue
        if r["trip"] is None:
            lines.append(f"| {r['id']} | ✗ not generated | – | {r['seconds']:.0f}s | {r['error'][:120]} |")
            continue
        failed = "; ".join(f"{c['name']} ({c['detail']})" for c in r["checks"] if not c["passed"]) or "–"
        lines.append(f"| {r['id']} | {'✓' if r['passed'] else '✗'} | {r['score']:.0%} | {r['seconds']:.0f}s | {failed.replace('|', '/')} |")
    return "\n".join(lines) + "\n"


async def main() -> int:
    parser = argparse.ArgumentParser(description="Run the VOYAGE planner evaluation.")
    parser.add_argument("--base-url", default=os.getenv("EVAL_BASE_URL", "http://127.0.0.1:8000"))
    parser.add_argument("--only", default="", help="Comma-separated brief ids")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--concurrency", type=int, default=1, help="Plans generated at once (keep low on free models)")
    parser.add_argument("--retries", type=int, default=1)
    parser.add_argument("--pause", type=float, default=15, help="Seconds before a retry")
    parser.add_argument("--min-pass", type=float, default=0.8, help="Pass-rate below which the run exits 1")
    parser.add_argument("--rescore", default="", help="Re-check plans saved in an earlier results JSON")
    parser.add_argument("--untested", nargs="?", const="latest", default="",
                        help="Only the trips not tested in an earlier run (default: the most recent results file)")
    parser.add_argument("--out", default=str(HERE / "results"))
    args = parser.parse_args()

    only = [s.strip() for s in args.only.split(",") if s.strip()]
    if args.untested:
        if args.untested == "latest":
            files = sorted(Path(args.out).glob("*.json"))
            if not files:
                sys.exit("No earlier results to take untested trips from.")
            source = files[-1]
        else:
            source = Path(args.untested)
        only = json.loads(source.read_text(encoding="utf-8"))["summary"].get("not_tested", [])
        if not only:
            sys.exit(f"Every trip in {source.name} was tested.")
        print(f"Re-running {len(only)} untested trips from {source.name}")
    briefs = load_briefs(only, args.limit or None)
    started = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M")

    if args.rescore:
        saved = {r["id"]: r for r in json.loads(Path(args.rescore).read_text(encoding="utf-8"))["results"]}
        rows = [score_outcome(b, saved.get(b.id, {"trip": None, "error": "not in saved file"})) for b in briefs]
    else:
        headers = {}
        if os.getenv("VOYAGE_PROXY_SECRET"):
            headers["X-Voyage-Proxy-Secret"] = os.environ["VOYAGE_PROXY_SECRET"]
        if os.getenv("EVAL_BEARER_TOKEN"):  # when PLANNER_REQUIRE_AUTH=true
            headers["Authorization"] = f"Bearer {os.environ['EVAL_BEARER_TOKEN']}"
        semaphore = asyncio.Semaphore(max(1, args.concurrency))
        timeout = httpx.Timeout(connect=10, read=120, write=10, pool=10)
        rows: list[dict] = []
        limited_in_a_row = 0
        async with httpx.AsyncClient(timeout=timeout) as client:
            async def one(index: int, brief: Brief):
                nonlocal limited_in_a_row
                async with semaphore:
                    if limited_in_a_row >= 2:
                        print(f"[{index}/{len(briefs)}] {brief.id} – skipped, provider rate limit", flush=True)
                        rows.append(score_outcome(brief, {"trip": None, "error": "rate limit: skipped after earlier limits"}, attempts=0))
                        return
                    print(f"[{index}/{len(briefs)}] {brief.id} …", flush=True)
                    row = await run_brief(client, args.base_url, brief, headers, args.retries, args.pause)
                    limited_in_a_row = limited_in_a_row + 1 if row.get("status") == "not_tested" else 0
                    if limited_in_a_row == 2:
                        print("    OpenRouter is rate-limiting: skipping the rest. Free models allow 50 requests per UTC day "
                              "(1,000 after buying 10 credits); failed calls count too.", flush=True)
                    mark = {"passed": "✓", "not_tested": "–"}.get(row.get("status"), "✗")
                    why = row["error"][:80] or "; ".join(c["name"] for c in row["checks"] if not c["passed"])
                    print(f"    {mark} {brief.id} {row['score']:.0%} in {row['seconds']:.0f}s {why}", flush=True)
                    rows.append(row)
            await asyncio.gather(*(one(i, b) for i, b in enumerate(briefs, start=1)))
        order = {b.id: i for i, b in enumerate(briefs)}
        rows.sort(key=lambda r: order[r["id"]])

    summary = summarise(rows)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{started}.json").write_text(json.dumps({"summary": summary, "results": rows}, ensure_ascii=False, indent=2), encoding="utf-8")
    report = markdown(summary, rows, started)
    (out / f"{started}.md").write_text(report, encoding="utf-8")
    (out / "latest.md").write_text(report, encoding="utf-8")
    print()
    skipped = f"; {len(summary['not_tested'])} not tested (rate limit)" if summary["not_tested"] else ""
    print(f"{summary['passed']}/{summary['briefs']} tested passed ({summary['pass_rate']:.0%}){skipped}; report: {out / (started + '.md')}")
    if not summary["briefs"]:
        return 2  # nothing was tested
    return 0 if summary["pass_rate"] >= args.min_pass else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
