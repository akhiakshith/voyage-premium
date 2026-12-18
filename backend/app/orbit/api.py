from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.dependencies import current_user

from .router import OrbitLLM

router = APIRouter(prefix="/api/orbit", tags=["orbit"])

_llm: OrbitLLM | None = None


def get_llm() -> OrbitLLM:
    global _llm
    if _llm is None:
        _llm = OrbitLLM.from_env()
    return _llm


@router.get("/health")
async def health(llm: OrbitLLM = Depends(get_llm)):
    """Public and deliberately minimal: is each provider configured and is its circuit closed.
    No keys, no usage numbers, no outbound calls."""
    providers = {
        name: {"configured": row["configured"], "circuit": row["circuit"]}
        for name, row in (await llm.health(deep=False)).items()
    }
    usable = [n for n, r in providers.items() if r["configured"] and r["circuit"] != "open"]
    return {"status": "ok" if len(usable) == len(providers) else "degraded" if usable else "unavailable",
            "providers": providers}


@router.get("/status")
async def status(deep: bool = False, llm: OrbitLLM = Depends(get_llm), _user=Depends(current_user)):
    """Signed-in users only: today's usage per provider; with deep=true also asks each configured
    provider whether the configured model exists (one cheap GET /models per provider)."""
    return {"providers": await llm.health(deep=deep),
            "routing": {"IN": ["groq", "zai"], "ROW": ["zai", "groq"]},
            "notes": ["usage counters are in-memory and reset when the service restarts"]}
