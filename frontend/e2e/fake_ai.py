"""Deterministic stand-in for the OpenRouter chat completions API, used by the
end-to-end tests so they are free, fast and give the same plan every time. Behaviour is selected by keywords in the prompt:
  FAIL_DAY2   -> Day 2 comes back with no activities (invalid structure)
  GARBAGE     -> non-JSON content
  RATE429     -> HTTP 429 with a quota message
  SLOWCALL    -> each call sleeps 4 seconds
  BADPERIOD   -> activities use unexpected period values / non-list highlights
Run: python3 -I e2e/fake_ai.py <port>   (started automatically by playwright.config.ts)
"""
import json
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CALLS = []


def day_payload(n, city, bad=False):
    acts = []
    for i, period in enumerate(["morning", "afternoon", "evening"]):
        acts.append({
            "period": ("Late Morning" if bad and i == 0 else period),
            "time": f"{9 + i * 4:02d}:00",
            "title": f"{city} activity {n}.{i + 1}",
            "description": "Walk the old quarter.",
            "duration": "2 hours",
            "estimatedCost": "1500 INR",
            "localTip": "Go early.", "why": "Early slots beat the heat and the crowds.",
            "lat": 35.0 + n * 0.01 + i * 0.004,
            "lng": 135.75 + i * 0.006,
        })
    return {"day": f"Day {n}", "location": city, "title": f"Day {n} in {city}", "activities": acts,
            "transport": "Metro", "stay": f"{city} centre", "stayCost": "₹9,000", "transportCost": "800"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        # Health check for Playwright's webServer wait.
        self.reply(200, {"ok": True, "calls": len(CALLS)})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        prompt = body["messages"][-1]["content"]
        CALLS.append(prompt[:120])
        if "SLOWCALL" in prompt:
            time.sleep(4)
        if "RATE429" in prompt:
            return self.reply(429, {"error": {"message": "Rate limit exceeded: free-models-per-day"}})
        bad = "BADPERIOD" in prompt
        dest = (re.search(r"(?:to|in) ([A-Z][a-z]+)", prompt) or [None, "Kyoto"])[1]
        if "GARBAGE" in prompt:
            content = "Sure! Here is your plan: ..."
        elif "CHANGE REQUEST" in prompt:
            content = json.dumps({"days": [1, 2], "summary": "Swapped in cheaper stays and food on Days 1 and 2."})
        elif "Recommend 3 to 5" in prompt:
            content = json.dumps({"destinations": [
                {"name": n, "country": "Japan", "tagline": "t", "description": "d", "whyItFits": "w",
                 "estimatedBudget": "150000", "currency": "INR", "bestFor": ["food"], "highlights": ["h"],
                 **({} if n == "Nara" else {"latitude": 35.0, "longitude": 135.7})}
                for n in ("Kyoto", "Osaka", "Nara")]})
        elif "Create exactly ONE detailed itinerary day" in prompt:
            n = int(re.search(r"Day (\d+) of", prompt).group(1))
            day = day_payload(n, dest, bad)
            if "THE TRAVELLER ASKED FOR THIS CHANGE" in prompt:
                day["title"] = f"Day {n} (revised)"
                day["stayCost"] = "5000"
            if "FAIL_DAY2" in prompt and n == 2:
                day["activities"] = []
            content = json.dumps({"dailyItinerary": [day]})
        elif "trip overview" in prompt.lower():
            m = re.search(r"exactly (\d+) days", prompt)
            content = json.dumps({"title": f"{dest} escape", "destination": dest, "overview": "A calm trip.",
                                  "duration": f"{m.group(1) if m else '?'} days", "estimatedBudget": "120000",
                                  "currency": "INR",
                                  "cities": [{"name": dest, "days": "all", "description": "d",
                                              "highlights": ("temples" if bad else ["temples"])}],
                                  "practicalNotes": ["Carry cash"]})
        else:
            m = re.search(r"(\d+) days", prompt)
            n = int(m.group(1)) if m else 3
            content = json.dumps({"title": "t", "destination": dest, "overview": "o", "duration": f"{n} days",
                                  "estimatedBudget": "1", "currency": "INR", "cities": [],
                                  "dailyItinerary": [day_payload(i, dest) for i in range(1, n + 1)],
                                  "practicalNotes": []})
        self.reply(200, {"choices": [{"message": {"content": content}, "finish_reason": "stop"}],
                         "usage": {"prompt_tokens": 10, "completion_tokens": 10}})

    def reply(self, status, obj):
        data = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
