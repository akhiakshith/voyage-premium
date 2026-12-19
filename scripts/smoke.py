#!/usr/bin/env python3
"""Post-deploy smoke check for VOYAGE. Standard library only.

    python3 scripts/smoke.py
    python3 scripts/smoke.py --site https://voyage-development.vercel.app \
        --api https://voyage-backend-3tce.onrender.com

It checks that the backend is awake, the main pages load, and the website can
reach the planner service. It sends an empty planner request on purpose, so it
never uses AI quota. It does not read or print any secret.
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.request

PAGES = ["/", "/explore", "/explore/kyoto", "/plan", "/stays", "/login", "/privacy", "/terms"]


def fetch(url, method="GET", body=None, timeout=60):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json", "User-Agent": "voyage-smoke/1"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(2000).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read(2000).decode("utf-8", "replace")
    except Exception as e:  # network error, timeout
        return 0, str(e)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", default="https://voyage-development.vercel.app")
    ap.add_argument("--api", default="https://voyage-backend-3tce.onrender.com")
    ap.add_argument("--wake-seconds", type=int, default=120, help="how long to wait for a sleeping backend")
    a = ap.parse_args()
    site, api = a.site.rstrip("/"), a.api.rstrip("/")
    results = []

    def record(name, ok, note=""):
        results.append(ok)
        print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  ({note})" if note else ""))

    # 1. Backend health, allowing for a free-plan cold start.
    start, status, body = time.time(), 0, ""
    while time.time() - start < a.wake_seconds:
        status, body = fetch(f"{api}/api/v1/health", timeout=30)
        if status == 200:
            break
        time.sleep(10)
    healthy = status == 200 and '"healthy"' in body
    record("backend health", healthy, f"HTTP {status}, {int(time.time() - start)}s")

    # 2. Pages.
    for path in PAGES:
        status, _ = fetch(site + path)
        record(f"page {path}", status == 200, f"HTTP {status}")

    # 3. Website -> planner service. An empty body should be rejected by the
    #    backend with 422 (or 400/429), which proves the two are connected.
    status, body = fetch(f"{site}/api/plan", "POST", {})
    connected = status in (400, 422, 429)
    note = f"HTTP {status}"
    if status == 503:
        note += ", VOYAGE_API_URL missing or backend unreachable"
    elif status == 404:
        note += ", backend build is out of date"
    record("website reaches planner", connected, note)

    failed = results.count(False)
    print(f"\n{len(results) - failed}/{len(results)} checks passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
