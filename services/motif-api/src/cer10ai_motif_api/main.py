from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from starlette.middleware.sessions import SessionMiddleware
from starlette.types import ASGIApp, Receive, Scope, Send

from cer10ai_motif_api.adapters import AdapterError
from cer10ai_motif_api.auth import build_oauth, router
from cer10ai_motif_api.db import Database
from cer10ai_motif_api.routes import router as api_router
from cer10ai_motif_api.settings import Settings, get_settings
from cer10ai_motif_api.storage import FileStorage

# Multipart framing and form fields on top of the file itself.
UPLOAD_OVERHEAD_BYTES = 64 * 1024


class UploadSizeLimit:
    """Rejects oversized uploads by Content-Length before the body is read."""

    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.limit = max_bytes + UPLOAD_OVERHEAD_BYTES

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if (
            scope["type"] == "http"
            and scope["method"] == "POST"
            and scope["path"] == "/api/uploads"
        ):
            length = dict(scope["headers"]).get(b"content-length", b"")
            if length.isdigit() and int(length) > self.limit:
                response = JSONResponse({"detail": "The file is too large"}, status_code=413)
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)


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
    app.state.db = Database(settings.database_url)
    app.state.db.migrate()
    app.state.storage = FileStorage(settings.storage_path)

    @app.exception_handler(AdapterError)
    def adapter_error(_request: Request, exc: AdapterError) -> Response:  # pyright: ignore[reportUnusedFunction]
        return JSONResponse({"detail": exc.message}, status_code=exc.status_code)

    app.add_middleware(UploadSizeLimit, max_bytes=settings.max_upload_bytes)
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.session_secret,
        session_cookie="motif_session",
        max_age=settings.session_max_age_seconds,
        same_site="lax",
        https_only=settings.is_prod,
    )
    app.include_router(router)
    app.include_router(api_router)
    return app


def get_app() -> FastAPI:
    """Factory entrypoint: `uvicorn cer10ai_motif_api.main:get_app --factory`."""
    return create_app()
