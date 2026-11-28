from collections.abc import Callable
from typing import Any

import pytest
from fastapi import Request
from fastapi.responses import RedirectResponse
from fastapi.testclient import TestClient

from cer10ai_motif_api.main import create_app
from cer10ai_motif_api.settings import Settings


class FakeOidc:
    """Stands in for the authlib OIDC client so tests never call a real IdP."""

    def __init__(self) -> None:
        self.claims: dict[str, Any] = {}
        self.fail = False

    async def authorize_redirect(self, request: Request, redirect_uri: str) -> RedirectResponse:
        return RedirectResponse(f"https://idp.test/authorize?redirect_uri={redirect_uri}")

    async def authorize_access_token(self, request: Request) -> dict[str, Any]:
        if self.fail:
            raise RuntimeError("bad state")
        return {"userinfo": self.claims}


class FakeOAuth:
    def __init__(self, oidc: FakeOidc) -> None:
        self.oidc = oidc


@pytest.fixture
def oidc() -> FakeOidc:
    return FakeOidc()


@pytest.fixture
def make_client(oidc: FakeOidc) -> Callable[..., TestClient]:
    def _make(**overrides: Any) -> TestClient:
        settings = Settings(
            _env_file=None,  # pyright: ignore[reportCallIssue]
            allowed_emails="me@example.com",
            **overrides,
        )
        app = create_app(settings)
        app.state.oauth = FakeOAuth(oidc)
        return TestClient(app, follow_redirects=False)

    return _make


@pytest.fixture
def client(make_client: Callable[..., TestClient]) -> TestClient:
    return make_client()
