from __future__ import annotations

import json
import re

_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.I)


def parse_json_object(text: str) -> dict:
    """Parse a model answer into a dict.

    Accepts clean JSON, JSON wrapped in markdown fences, and JSON surrounded by
    prose. Raises ValueError if no JSON *object* can be recovered. Never repairs
    or invents content: a truncated object is an error, not something to patch.
    """
    if not isinstance(text, str) or not text.strip():
        raise ValueError("empty answer")
    cleaned = _FENCE.sub("", text.strip()).strip()
    try:
        value = json.loads(cleaned)
    except json.JSONDecodeError:
        value = _first_balanced_object(cleaned)
    if not isinstance(value, dict):
        raise ValueError("answer is not a JSON object")
    return value


def _first_balanced_object(text: str):
    start = text.find("{")
    while start != -1:
        depth, in_str, esc = 0, False, False
        for i in range(start, len(text)):
            c = text[i]
            if in_str:
                if esc:
                    esc = False
                elif c == "\\":
                    esc = True
                elif c == '"':
                    in_str = False
                continue
            if c == '"':
                in_str = True
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    try:
                        return json.loads(text[start : i + 1])
                    except json.JSONDecodeError:
                        break
        start = text.find("{", start + 1)
    raise ValueError("no JSON object found in answer")
