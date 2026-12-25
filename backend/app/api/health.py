from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict:
    # Public on purpose (used by Docker / the host). Reveals nothing about the config.
    return {"status": "ok"}
