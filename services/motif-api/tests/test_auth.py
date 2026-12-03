from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from cer10ai_motif_api.auth import safe_next
from cer10ai_motif_api.settings import Settings

from .conftest import FakeOidc

GOOD = {"sub": "123", "email": "Me@Example.com", "email_verified": True, "name": "Me"}


def test_health(client: TestClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok"}


def test_me_requires_login(client: TestClient) -> None:
    assert client.get("/api/me").status_code == 401


def test_login_redirects_to_idp(client: TestClient) -> None:
    resp = client.get("/auth/login?next=/projects")
    assert resp.status_code == 307
    assert resp.headers["location"].startswith("https://idp.test/authorize")
    assert "/auth/callback" in resp.headers["location"]


def test_callback_allows_listed_user_and_redirects_to_next(
    client: TestClient, oidc: FakeOidc
) -> None:
    oidc.claims = GOOD
    client.get("/auth/login?next=/projects")
    resp = client.get("/auth/callback")
    assert resp.status_code == 307
    assert resp.headers["location"] == "/projects"
    me = client.get("/api/me")
    assert me.status_code == 200
    assert me.json() == {"sub": "123", "email": "Me@Example.com", "name": "Me"}


@pytest.mark.parametrize(
    "claims",
    [
        {**GOOD, "email": "other@example.com"},
        {**GOOD, "email_verified": False},
        {"sub": "1"},
    ],
)
def test_callback_rejects_unlisted_or_unverified(
    client: TestClient, oidc: FakeOidc, claims: dict[str, Any]
) -> None:
    oidc.claims = claims
    assert client.get("/auth/callback").status_code == 403
    assert client.get("/api/me").status_code == 401


def test_callback_failure_is_400(client: TestClient, oidc: FakeOidc) -> None:
    oidc.fail = True
    assert client.get("/auth/callback").status_code == 400


def test_logout_clears_session(client: TestClient, oidc: FakeOidc) -> None:
    oidc.claims = GOOD
    client.get("/auth/callback")
    assert client.get("/api/me").status_code == 200
    assert client.post("/auth/logout").status_code == 204
    assert client.get("/api/me").status_code == 401


def test_session_expires(make_client: Callable[..., TestClient], oidc: FakeOidc) -> None:
    client = make_client(session_max_age_seconds=-1)
    oidc.claims = GOOD
    client.get("/auth/callback")
    assert client.get("/api/me").status_code == 401


def test_auth_disabled_in_local(make_client: Callable[..., TestClient]) -> None:
    client = make_client(auth_disabled=True)
    assert client.get("/api/me").json()["sub"] == "local-dev"


@pytest.mark.parametrize("auth_disabled", [False, True])
@pytest.mark.parametrize(
    ("target", "expected"),
    [
        ("/projects?tab=audio#recent", "/projects?tab=audio#recent"),
        ("https://evil.test", "/"),
        ("//evil.test", "/"),
        ("/\\evil.test", "/"),
        ("/\t/evil.test", "/"),
    ],
)
def test_login_redirect_stays_on_site(
    make_client: Callable[..., TestClient],
    oidc: FakeOidc,
    auth_disabled: bool,
    target: str,
    expected: str,
) -> None:
    client = make_client(auth_disabled=auth_disabled)
    response = client.get("/auth/login", params={"next": target})
    if not auth_disabled:
        oidc.claims = GOOD
        response = client.get("/auth/callback")
    assert response.status_code == 307
    assert response.headers["location"] == expected


@pytest.mark.parametrize(
    ("target", "expected"),
    [
        ("/ok", "/ok"),
        (None, "/"),
        ("https://evil.test", "/"),
        ("//evil.test", "/"),
        ("/\\evil.test", "/"),
        ("/\t/evil.test", "/"),
        ("/projects?tab=audio#recent", "/projects?tab=audio#recent"),
    ],
)
def test_safe_next(target: str | None, expected: str) -> None:
    assert safe_next(target) == expected


PROD: dict[str, Any] = {
    "app_env": "prod",
    "base_url": "https://cer10.example.com",
    "session_secret": "x" * 32,
    "oidc_client_id": "id",
    "oidc_client_secret": "secret",
    "allowed_emails": "me@example.com",
    "database_url": "postgresql+psycopg://motif:pw@postgres:5432/motif",
}


def test_prod_settings_valid() -> None:
    assert Settings(_env_file=None, **PROD).is_prod  # pyright: ignore[reportCallIssue]


@pytest.mark.parametrize(
    "override",
    [
        {"auth_disabled": True},
        {"base_url": "http://cer10.example.com"},
        {"session_secret": "short"},
        {"oidc_client_secret": ""},
        {"allowed_emails": ""},
        {"database_url": "sqlite:///motif.db"},
    ],
)
def test_prod_settings_fail_closed(override: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, **{**PROD, **override})  # pyright: ignore[reportCallIssue]
