import asyncio
import json
import logging
import os
import time

import httpx
from fastapi import HTTPException

logger = logging.getLogger("voyage.ai")


def _schemas(mode: str) -> dict:
    discovery = {
        "type": "OBJECT",
        "properties": {
            "destinations": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "name": {"type": "STRING"},
                        "country": {"type": "STRING"},
                        "tagline": {"type": "STRING"},
                        "description": {"type": "STRING"},
                        "whyItFits": {"type": "STRING"},
                        "estimatedBudget": {"type": "STRING"},
                        "currency": {"type": "STRING"},
                        "bestFor": {"type": "ARRAY", "items": {"type": "STRING"}},
                        "highlights": {"type": "ARRAY", "items": {"type": "STRING"}},
                        "latitude": {"type": "NUMBER"},
                        "longitude": {"type": "NUMBER"},
                    },
                    "required": [
                        "name", "country", "tagline", "description", "whyItFits",
                        "estimatedBudget", "currency", "bestFor", "highlights",
                    ],
                },
            }
        },
        "required": ["destinations"],
    }
    activity = {
        "type": "OBJECT",
        "properties": {
            "period": {"type": "STRING", "enum": ["morning", "afternoon", "evening", "flexible"]},
            "time": {"type": "STRING"},
            "title": {"type": "STRING"},
            "description": {"type": "STRING"},
            "duration": {"type": "STRING"},
            "estimatedCost": {"type": "STRING"},
            "localTip": {"type": "STRING"},
            "why": {"type": "STRING"},
        },
        "required": ["period", "time", "title", "description", "duration", "estimatedCost", "localTip"],
    }
    itinerary = {
        "type": "OBJECT",
        "properties": {
            "title": {"type": "STRING"},
            "destination": {"type": "STRING"},
            "overview": {"type": "STRING"},
            "duration": {"type": "STRING"},
            "estimatedBudget": {"type": "STRING"},
            "currency": {"type": "STRING"},
            "cities": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "name": {"type": "STRING"},
                        "days": {"type": "STRING"},
                        "description": {"type": "STRING"},
                        "highlights": {"type": "ARRAY", "items": {"type": "STRING"}},
                    },
                    "required": ["name", "days", "description", "highlights"],
                },
            },
            "dailyItinerary": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "day": {"type": "STRING"},
                        "location": {"type": "STRING"},
                        "title": {"type": "STRING"},
                        "activities": {"type": "ARRAY", "items": activity},
                        "transport": {"type": "STRING"},
                        "stay": {"type": "STRING"},
                    },
                    "required": ["day", "location", "title", "activities", "transport", "stay"],
                },
            },
            "practicalNotes": {"type": "ARRAY", "items": {"type": "STRING"}},
        },
        "required": [
            "title", "destination", "overview", "duration", "estimatedBudget",
            "currency", "cities", "dailyItinerary", "practicalNotes",
        ],
    }
    return discovery if mode == "discover" else itinerary


async def generate_json(
    prompt: str,
    mode: str,
    *,
    max_tokens: int = 12000,
    timeout_seconds: float = 75.0,
    system: str | None = None,
    user_content: list | None = None,
    plugins: list | None = None,
) -> tuple[dict, str]:
    """`user_content` replaces the text prompt with multimodal parts (images, files),
    `system` replaces the default system line and `plugins` passes OpenRouter plugins
    (for example the PDF reader). All three are optional; the planner does not use them."""
    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key:
        raise HTTPException(
            503,
            "OPENROUTER_API_KEY is not configured for the FastAPI service.",
        )

    model = os.getenv("OPENROUTER_MODEL", "openrouter/free").strip() or "openrouter/free"
    generation_started = time.monotonic()
    deadline = generation_started + timeout_seconds

    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(timeout_seconds, connect=min(5.0, timeout_seconds))
        ) as client:
            remaining = deadline - time.monotonic()
            url = (
                os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1")
                .rstrip("/") + "/chat/completions"
            )

            request_headers = {
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": os.getenv(
                    "OPENROUTER_SITE_URL",
                    "https://voyage-development.vercel.app",
                ),
                "X-Title": "VOYAGE Travel Planner",
            }

            request_payload = {
                "model": model,
                "reasoning": {"enabled": False},
                "messages": [
                    {
                        "role": "system",
                        "content": system or (
                            "Return only valid JSON. Follow the exact "
                            "output structure in the user prompt. "
                            "Do not use markdown fences."
                        ),
                    },
                    {"role": "user", "content": user_content if user_content is not None else prompt},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.5,
                "max_tokens": max_tokens,
            }

            if plugins:
                request_payload["plugins"] = plugins

            response = None

            for attempt in range(3):
                remaining = deadline - time.monotonic()
                if remaining <= 1:
                    raise HTTPException(
                        503,
                        "The AI provider is taking too long. Please retry shortly.",
                    )

                response = await asyncio.wait_for(
                    client.post(
                        url,
                        headers=request_headers,
                        json=request_payload,
                        timeout=httpx.Timeout(
                            remaining,
                            connect=min(5.0, remaining),
                        ),
                    ),
                    timeout=remaining,
                )

                if response.status_code not in (429, 500, 502, 503, 504):
                    break

                body_text = getattr(response, "text", "")[:1500]
                body_lower = body_text.lower()

                quota_exhausted = (
                    response.status_code == 429
                    and any(term in body_lower for term in (
                        "free-models-per-day",
                        "daily limit",
                        "quota exceeded",
                        "insufficient credits",
                        "limit exceeded",
                    ))
                )

                if response.status_code in (429, 503) or quota_exhausted or attempt == 2:
                    break

                retry_after = getattr(response, "headers", {}).get("Retry-After", "")
                try:
                    delay = float(retry_after)
                except (TypeError, ValueError):
                    delay = min(2 ** attempt, 4)

                if delay <= 0 or delay > 5 or time.monotonic() + delay >= deadline:
                    break

                logger.warning(
                    "OpenRouter temporary failure | status=%s | attempt=%s/3 "
                    "| retry_in=%.1fs | model=%s",
                    response.status_code,
                    attempt + 1,
                    delay,
                    model,
                )
                await asyncio.sleep(delay)

            if response is None:
                raise HTTPException(503, "OpenRouter did not return a response.")

    except (httpx.TimeoutException, httpx.NetworkError, asyncio.TimeoutError):
        logger.exception("OpenRouter request failed | mode=%s | model=%s", mode, model)
        raise HTTPException(
            503,
            "OpenRouter timed out or could not be reached. Please retry shortly.",
        )

    if response.status_code in (401, 403):
        raise HTTPException(
            502,
            "OpenRouter rejected its credentials. Check the backend configuration.",
        )

    if response.status_code == 429:
        provider_error = getattr(response, "text", "")[:1000]
        logger.warning(
            "OpenRouter rate limited | model=%s | retry_after=%s | response=%s",
            model,
            getattr(response, "headers", {}).get("Retry-After", "not provided"),
            provider_error,
        )
        raise HTTPException(
            503,
            "OpenRouter rate limit reached. The free AI provider is currently rate-limiting requests. "
            "Please wait before trying again. No paid model was used.",
        )

    if response.status_code >= 500:
        logger.warning(
            "OpenRouter server error | status=%s | model=%s | response=%s",
            response.status_code,
            model,
            getattr(response, "text", "")[:1000],
        )
        raise HTTPException(
            503,
            f"OpenRouter is temporarily unavailable ({response.status_code}).",
        )

    if response.status_code >= 400:
        logger.warning(
            "OpenRouter rejected request | status=%s | response=%s",
            response.status_code,
            getattr(response, "text", "")[:1000],
        )
        raise HTTPException(
            502,
            f"OpenRouter rejected the request ({response.status_code}).",
        )

    try:
        payload = response.json()
        choices = payload.get("choices") or []
        choice = choices[0] if choices else {}
        message = choice.get("message") or {}
        content = message.get("content") or ""
        finish_reason = choice.get("finish_reason", "unknown")
        usage = payload.get("usage") or {}

        if isinstance(content, list):
            output = "".join(
                part.get("text", "")
                for part in content
                if isinstance(part, dict)
            )
        else:
            output = content if isinstance(content, str) else ""

        if not output.strip():
            raise HTTPException(
                502,
                f"OpenRouter returned empty content (finish reason: {finish_reason}).",
            )

        parsed = json.loads(output.strip())

    except HTTPException:
        raise
    except (ValueError, KeyError, TypeError, IndexError):
        logger.error(
            "OpenRouter returned invalid JSON | mode=%s | model=%s | "
            "finish_reason=%s | completion_tokens=%s | output_chars=%s | "
            "elapsed=%.2fs",
            mode,
            model,
            finish_reason,
            usage.get("completion_tokens", "unknown"),
            len(output) if "output" in locals() else 0,
            time.monotonic() - generation_started,
        )
        if finish_reason == "length":
            raise HTTPException(
                502,
                "The AI response reached its output limit before completing. "
                "The itinerary needs to be generated in smaller sections.",
            )
        raise HTTPException(502, "OpenRouter returned an invalid JSON response.")

    if not isinstance(parsed, dict):
        raise HTTPException(502, "OpenRouter response must be a JSON object.")

    elapsed = time.monotonic() - generation_started
    logger.info(
        "AI generation completed | provider=openrouter | mode=%s | "
        "model=%s | duration=%.2fs | finish_reason=%s | "
        "prompt_tokens=%s | completion_tokens=%s",
        mode,
        model,
        elapsed,
        finish_reason,
        usage.get("prompt_tokens", "unknown"),
        usage.get("completion_tokens", "unknown"),
    )

    return parsed, model
