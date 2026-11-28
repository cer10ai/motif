from fastapi import FastAPI
from starlette.middleware.sessions import SessionMiddleware

from cer10ai_motif_api.auth import build_oauth, router
from cer10ai_motif_api.settings import Settings, get_settings


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    app = FastAPI(
        title="Motif API",
        docs_url=None,
        redoc_url=None,
        openapi_url=None if settings.is_prod else "/api/openapi.json",
    )
    app.state.settings = settings
    app.state.oauth = build_oauth(settings)
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.session_secret,
        session_cookie="motif_session",
        max_age=settings.session_max_age_seconds,
        same_site="lax",
        https_only=settings.is_prod,
    )
    app.include_router(router)
    return app


def get_app() -> FastAPI:
    """Factory entrypoint: `uvicorn cer10ai_motif_api.main:get_app --factory`."""
    return create_app()
