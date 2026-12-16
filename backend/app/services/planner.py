import re

from fastapi import HTTPException

from app.integrations.openrouter import generate_json
from app.schemas.planner import PlannerRequest


def resolve_duration(prompt: str, selected: str) -> str:
    days = re.search(r"\b(\d{1,2})\s*[- ]?days?\b", prompt, re.I)
    if days:
        return f"{int(days.group(1))} days"
    weeks = re.search(r"\b(\d{1,2})\s*[- ]?weeks?\b", prompt, re.I)
    if weeks:
        return f"{int(weeks.group(1)) * 7} days"
    return selected


def planner_prompt(data: PlannerRequest) -> str:
    history = "\n".join(
        f"{message.get('role', 'user').upper()}: {message.get('content', '')[:4000]}"
        for message in data.messages[-12:]
        if message.get("role") in {"user", "assistant"}
    )
    duration = resolve_duration(data.prompt, data.duration)
    if data.mode == "discover":
        return f"""You are VOYAGE, an expert travel discovery planner. Recommend 3 to 5 distinct, practical destinations. Respect duration, travellers, total budget, currency, dates and age group. Explain specifically why each fits. Give realistic approximate total trip budgets, not live quotes. Never invent bookings, live availability, schedules or prices. Return only JSON object with key destinations, an array of objects containing name,country,tagline,description,whyItFits,estimatedBudget,currency,bestFor,highlights,latitude,longitude.
REQUEST: {data.prompt}
DURATION: {duration}; TRAVELLERS: {data.travellers}; TOTAL BUDGET: {data.budget} {data.currency}; DATES: {data.startDate or 'To confirm'} to {data.endDate or 'To confirm'}; AGE GROUP: {data.ageGroups or data.ageGroup}
HISTORY: {history}"""
    return f"""You are VOYAGE, an expert travel designer. Produce a detailed, realistic itinerary. Follow the latest request and history; respect budget, traveller count and exact duration; create exactly the requested number of days; group nearby attractions; include realistic travel times, meal breaks, rest, local experiences, transport, stay neighbourhoods and practical notes. All costs are estimates, never claim bookings or live availability. Avoid vague activities and fabricated schedules. Return only JSON matching this shape:
{{"title":"string","destination":"string","overview":"string","duration":"string","estimatedBudget":"string","currency":"string","cities":[{{"name":"string","days":"string","description":"string","highlights":["string"]}}],"dailyItinerary":[{{"day":"Day 1","location":"string","title":"string","activities":[{{"period":"morning|afternoon|evening|flexible","time":"string","title":"string","description":"string","duration":"string","estimatedCost":"string","localTip":"string"}}],"transport":"string","stay":"string"}}],"practicalNotes":["string"]}}
TRIP DETAILS: {duration}; travellers={data.travellers}; budget={data.budget} {data.currency}; dates={data.startDate or 'To confirm'} to {data.endDate or 'To confirm'}; age={data.ageGroup}
HISTORY: {history}
LATEST REQUEST: {data.prompt}"""


async def create_plan(data: PlannerRequest) -> dict:
    if bool(data.startDate) != bool(data.endDate):
        raise HTTPException(400, "Please provide both a start date and an end date, or leave both blank.")
    if data.startDate and data.endDate and data.endDate < data.startDate:
        raise HTTPException(400, "Your return date must be on or after your departure date.")

    parsed, model = await generate_json(planner_prompt(data), data.mode)
    if data.mode == "discover":
        destinations = parsed.get("destinations")
        if not isinstance(destinations, list) or not 3 <= len(destinations) <= 5:
            raise HTTPException(502, "OpenRouter returned an invalid destination response.")
        return {"destinations": destinations, "model": model, "provider": "openrouter"}

    days = parsed.get("dailyItinerary")
    requested_days = re.search(r"\d+", resolve_duration(data.prompt, data.duration))
    if not isinstance(days, list) or not days:
        raise HTTPException(502, "OpenRouter returned an itinerary without any days.")
    if requested_days and len(days) != int(requested_days.group()):
        raise HTTPException(502, "OpenRouter returned the wrong number of itinerary days.")
    return {"trip": parsed, "model": model, "provider": "openrouter"}
