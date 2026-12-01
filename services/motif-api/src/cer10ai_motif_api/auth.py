from typing import Any
from urllib.parse import urlparse, urlsplit

from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

from cer10ai_motif_api.settings import Settings

DEV_USER = {"sub": "local-dev", "email": "dev@localhost", "name": "Local Dev"}


class User(BaseModel):
    sub: str
    email: str
    name: str | None = None


def safe_next(target: str | None) -> str:
    """Only allow same-site relative redirects."""
    if not target or not target.startswith("/") or target.startswith("//") or "\\" in target:
        return "/"
    parts = urlsplit(target)
    if parts.scheme or parts.netloc:
        return "/"
    return target


def safe_next2(target: str | None) -> str:
    """Only allow same-site relative redirects."""
    if not target:
        return "/"
    candidate = target.strip()
    if not candidate:
        return "/"
    normalized = candidate.replace("\\", "/")
    parsed = urlparse(normalized)
    if parsed.scheme or parsed.netloc:
        return "/"
    if not normalized.startswith("/") or normalized.startswith("//"):
        return "/"
    return normalized


def build_oauth(settings: Settings) -> OAuth:
    oauth = OAuth()
    oauth.register(  # pyright: ignore[reportUnknownMemberType]
        name="oidc",
        client_id=settings.oidc_client_id,
        client_secret=settings.oidc_client_secret,
        server_metadata_url=f"{settings.oidc_issuer.rstrip('/')}/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )
    return oauth


def current_user(request: Request) -> User:
    settings: Settings = request.app.state.settings
    if settings.auth_disabled:
        return User(**DEV_USER)
    data = request.session.get("user")
    if not data:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return User(**data)


def is_allowed(settings: Settings, claims: dict[str, Any]) -> bool:
    email = str(claims.get("email", "")).lower()
    return bool(claims.get("email_verified")) and email in settings.allowed_email_set


router = APIRouter()


@router.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/api/me")
def me(user: User = Depends(current_user)) -> User:  # noqa: B008
    return user


@router.get("/auth/login")
async def login(request: Request, next: str | None = None) -> Response:  # noqa: A002
    settings: Settings = request.app.state.settings
    target = safe_next(next)
    if settings.auth_disabled:
        return RedirectResponse(target)
    request.session["next"] = target
    oauth: OAuth = request.app.state.oauth
    redirect_uri = f"{settings.base_url.rstrip('/')}/auth/callback"
    return await oauth.oidc.authorize_redirect(request, redirect_uri)  # pyright: ignore[reportUnknownMemberType, reportOptionalMemberAccess, reportAttributeAccessIssue]


@router.get("/auth/callback")
async def callback(request: Request) -> Response:
    settings: Settings = request.app.state.settings
    oauth: OAuth = request.app.state.oauth
    try:
        token = await oauth.oidc.authorize_access_token(request)  # pyright: ignore[reportUnknownMemberType, reportOptionalMemberAccess, reportAttributeAccessIssue, reportUnknownVariableType]
    except Exception as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Login failed") from exc
    claims: dict[str, Any] = dict(token.get("userinfo") or {})  # pyright: ignore[reportUnknownMemberType, reportUnknownArgumentType]
    if not is_allowed(settings, claims):
        request.session.clear()
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account is not allowed")
    target = safe_next(request.session.get("next"))
    request.session.clear()
    request.session["user"] = {
        "sub": claims["sub"],
        "email": claims["email"],
        "name": claims.get("name"),
    }
    return RedirectResponse(target)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request) -> Response:
    request.session.clear()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
