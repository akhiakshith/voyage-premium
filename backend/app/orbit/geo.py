from __future__ import annotations

import re
import unicodedata

# Routing signal is destination geography. This is a deterministic gazetteer, not
# a geocoder: it knows India (states, UTs and well-known destinations) and treats
# everything else as rest-of-world. A place it does not know routes to ROW unless the
# caller supplies the country, which is why research requests should carry `country`.

_INDIA_STATES = {
    "andhra pradesh", "arunachal pradesh", "assam", "bihar", "chhattisgarh", "goa", "gujarat", "haryana",
    "himachal pradesh", "jharkhand", "karnataka", "kerala", "madhya pradesh", "maharashtra", "manipur",
    "meghalaya", "mizoram", "nagaland", "odisha", "orissa", "punjab", "rajasthan", "sikkim", "tamil nadu",
    "telangana", "tripura", "uttar pradesh", "uttarakhand", "west bengal", "delhi", "new delhi", "ladakh",
    "jammu and kashmir", "jammu", "kashmir", "puducherry", "pondicherry", "chandigarh", "andaman and nicobar",
    "andaman", "lakshadweep", "daman and diu",
}
_INDIA_PLACES = {
    "mumbai", "bombay", "bengaluru", "bangalore", "chennai", "madras", "kolkata", "calcutta", "hyderabad", "pune",
    "ahmedabad", "jaipur", "udaipur", "jodhpur", "jaisalmer", "pushkar", "agra", "varanasi", "banaras", "rishikesh",
    "haridwar", "amritsar", "shimla", "manali", "dharamshala", "mcleodganj", "kasol", "leh", "srinagar", "gulmarg",
    "pahalgam", "darjeeling", "gangtok", "kochi", "cochin", "munnar", "alleppey", "alappuzha", "thekkady",
    "kovalam", "varkala", "mysore", "mysuru", "hampi", "coorg", "kodagu", "gokarna", "ooty", "kodaikanal",
    "pondy", "mahabalipuram", "madurai", "rameswaram", "kanyakumari", "tirupati", "visakhapatnam", "vizag",
    "bhubaneswar", "puri", "konark", "shillong", "cherrapunji", "kaziranga", "guwahati", "nainital", "mussoorie",
    "auli", "jim corbett", "ranthambore", "khajuraho", "bhopal", "indore", "ujjain", "nashik", "aurangabad",
    "ajanta", "ellora", "lonavala", "mahabaleshwar", "alibag", "panaji", "calangute", "baga", "anjuna",
    "palolem", "spiti", "kinnaur", "tawang", "gurugram", "gurgaon", "noida", "lucknow", "ayodhya", "gaya",
    "bodh gaya", "kolhapur", "tarkarli", "diu", "daman", "havelock", "port blair", "jaisalmer", "bikaner",
}
_INDIA_WORDS = {"india", "indian", "bharat"}


def _norm(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9 ]+", " ", text.lower()).strip()


def _tokens_contain(norm: str, phrase: str) -> bool:
    return re.search(rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])", norm) is not None


def resolve_region(destination: str | None = None, country: str | None = None) -> tuple[str, str]:
    """Return (region, reason) where region is "IN" or "ROW".

    An explicit `country` always wins over guessing from the destination text.
    """
    if country and country.strip():
        c = _norm(country)
        if c in ("in", "ind") or c in _INDIA_WORDS:
            return "IN", "country is India"
        return "ROW", "country given and is not India"
    n = _norm(destination or "")
    if not n:
        return "ROW", "no destination; defaulting to rest-of-world"
    if any(_tokens_contain(n, w) for w in _INDIA_WORDS):
        return "IN", "destination text names India"
    for phrase in sorted(_INDIA_STATES | _INDIA_PLACES, key=len, reverse=True):
        if _tokens_contain(n, phrase):
            return "IN", f"matched Indian place '{phrase}'"
    return "ROW", "no Indian place recognised"
