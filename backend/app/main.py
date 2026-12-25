import logging

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import frontend_compat, health, inspections, me, organizations
from app.core.config import get_settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
# httpx logs every request URL at INFO, and our Storage URLs carry a signed token.
# Keep tokens out of the logs.
for _noisy in ("httpx", "httpcore", "hpack"):
    logging.getLogger(_noisy).setLevel(logging.WARNING)


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(title="Solar AI Inspection API", version="0.1.0")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        allow_credentials=False,  # we use a Bearer token, not cookies
    )

    app.include_router(health.router)

    v1 = APIRouter(prefix="/api/v1")
    # Compatibility routes must be registered first: they expose the exact
    # contract consumed by the existing React app without frontend changes.
    v1.include_router(frontend_compat.router)
    v1.include_router(me.router)
    v1.include_router(organizations.router)
    v1.include_router(inspections.router)
    app.include_router(v1)

    return app


app = create_app()
