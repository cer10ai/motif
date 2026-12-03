import json
from collections.abc import Callable
from typing import Any, cast

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi import FastAPI
from fastapi.testclient import TestClient

from cer10ai_motif_api import jobs as queue
from cer10ai_motif_api.auth import User, current_user
from cer10ai_motif_api.db import Asset, Base, Database, new_id
from cer10ai_motif_api.storage import FileStorage, StorageError

WAV = b"RIFF" + b"\x00" * 200


class Api:
    """A test client whose signed-in user can be switched to check user scoping."""

    def __init__(self, client: TestClient) -> None:
        self.client = client
        self.user = User(sub="alice", email="alice@example.com")
        self.app = cast(FastAPI, client.app)
        self.app.dependency_overrides[current_user] = lambda: self.user

    def as_user(self, sub: str) -> None:
        self.user = User(sub=sub, email=f"{sub}@example.com")

    @property
    def db(self) -> Database:
        return self.app.state.db

    @property
    def storage(self) -> FileStorage:
        return self.app.state.storage

    def upload(self, filename: str = "take.wav", data: bytes = WAV, **form: str) -> Any:
        return self.client.post("/api/uploads", files={"file": (filename, data)}, data=form)


@pytest.fixture
def api(make_client: Callable[..., TestClient]) -> Api:
    return Api(make_client(max_upload_bytes=10_000, max_active_jobs=3))


def add_asset(api: Api, project_id: str, user: str, kind: str, fmt: str, **meta: Any) -> str:
    asset_id = new_id()
    with api.db.session() as session:
        session.add(
            Asset(
                id=asset_id,
                user_id=user,
                project_id=project_id,
                kind=kind,
                source="derived",
                format=fmt,
                filename=f"derived.{fmt}",
                storage_key=f"{user}/{project_id}/{asset_id}/derived.{fmt}",
                size_bytes=1,
                sha256="0" * 64,
                meta=meta,
            )
        )
        session.commit()
    return asset_id


def test_capabilities(api: Api) -> None:
    body = api.client.get("/api/capabilities").json()
    assert body["max_upload_bytes"] == 10_000
    assert body["input_adapters"] == ["upload", "capture"]
    assert {t["name"] for t in body["tools"]} == {"audio_to_midi", "midi_to_score", "convert_audio"}


def test_upload_creates_project_asset_and_transcription_job(api: Api) -> None:
    resp = api.upload(source="capture")
    assert resp.status_code == 201
    body = resp.json()
    assert body["asset"]["kind"] == "audio"
    assert body["asset"]["source"] == "capture"
    assert body["asset"]["format"] == "wav"
    assert body["job"]["tool"] == "audio_to_midi"
    assert body["job"]["status"] == "queued"
    assert body["job"]["input"] == {
        "asset_id": body["asset"]["id"],
        "options": {"min_note_ms": 80, "quantize": "1/16", "tempo_bpm": None},
    }
    assert body["project"]["name"].startswith("Take ")

    key = f"alice/{body['project']['id']}/{body['asset']['id']}/take.wav"
    assert api.storage.path(key).read_bytes() == WAV

    content = api.client.get(f"/api/assets/{body['asset']['id']}/content")
    assert content.content == WAV
    assert content.headers["content-type"] == "audio/wav"
    ranged = api.client.get(
        f"/api/assets/{body['asset']['id']}/content", headers={"Range": "bytes=0-3"}
    )
    assert ranged.status_code == 206
    assert ranged.content == b"RIFF"
    download = api.client.get(f"/api/assets/{body['asset']['id']}/content?download=1")
    assert download.headers["content-disposition"].startswith("attachment")


def test_upload_into_existing_project_and_name(api: Api) -> None:
    first = api.upload("a.wav", name="Hum").json()
    assert first["project"]["name"] == "Hum"
    second = api.upload("b.wav", project_id=first["project"]["id"]).json()
    assert second["project"]["id"] == first["project"]["id"]
    detail = api.client.get(f"/api/projects/{first['project']['id']}").json()
    assert len(detail["assets"]) == 2
    assert len(detail["jobs"]) == 2


@pytest.mark.parametrize(
    ("name", "data", "status"),
    [
        ("take.exe", WAV, 415),
        ("take.mid", b"MThd" + b"\x00" * 20, 415),
        ("take.wav", b"not audio at all", 415),
        ("take.wav", b"", 422),
        ("take.wav", b"RIFF" + b"\x00" * 20_000, 413),
    ],
)
def test_upload_rejections(api: Api, name: str, data: bytes, status: int) -> None:
    assert api.upload(name, data).status_code == status
    assert api.client.get("/api/projects").json() == []


def test_upload_rejects_disabled_source(api: Api) -> None:
    assert api.upload(source="nope").status_code == 400


def test_upload_is_rolled_back_when_job_limit_is_reached(api: Api) -> None:
    for _ in range(3):
        assert api.upload().status_code == 201
    assert api.upload().status_code == 429
    assert len(api.client.get("/api/projects").json()) == 3


def test_everything_is_scoped_to_the_user(api: Api) -> None:
    body = api.upload().json()
    asset_id, project_id, job_id = body["asset"]["id"], body["project"]["id"], body["job"]["id"]

    api.as_user("bob")
    assert api.client.get("/api/projects").json() == []
    for path in (
        f"/api/projects/{project_id}",
        f"/api/assets/{asset_id}",
        f"/api/assets/{asset_id}/content",
        f"/api/jobs/{job_id}",
        f"/api/jobs/{job_id}/events",
    ):
        assert api.client.get(path).status_code == 404, path
    assert api.client.patch(f"/api/projects/{project_id}", json={"name": "x"}).status_code == 404
    assert api.client.delete(f"/api/projects/{project_id}").status_code == 404
    job = api.client.post(
        "/api/jobs",
        json={"tool": "convert_audio", "input": {"asset_id": asset_id, "options": {}}},
    )
    assert job.status_code == 404
    assert api.upload(project_id=project_id).status_code == 404

    api.as_user("alice")
    assert api.client.get(f"/api/projects/{project_id}").status_code == 200


def test_job_requests_are_validated_and_reused(api: Api) -> None:
    body = api.upload().json()
    asset_id = body["asset"]["id"]
    payload = {
        "tool": "convert_audio",
        "input": {"asset_id": asset_id, "options": {"format": "mp3"}},
    }

    first = api.client.post("/api/jobs", json=payload)
    assert first.status_code == 201
    again = api.client.post("/api/jobs", json=payload)
    assert again.status_code == 200
    assert again.json()["id"] == first.json()["id"]

    other = api.client.post(
        "/api/jobs",
        json={
            "tool": "convert_audio",
            "input": {"asset_id": asset_id, "options": {"format": "wav"}},
        },
    )
    assert other.status_code == 201

    bad_options = {
        "tool": "audio_to_midi",
        "input": {"asset_id": asset_id, "options": {"quantize": "x"}},
    }
    assert api.client.post("/api/jobs", json=bad_options).status_code == 422
    unknown = {"tool": "nope", "input": {"asset_id": asset_id, "options": {}}}
    assert api.client.post("/api/jobs", json=unknown).status_code == 422
    wrong_kind = {"tool": "midi_to_score", "input": {"asset_id": asset_id, "options": {}}}
    assert api.client.post("/api/jobs", json=wrong_kind).status_code == 422


def test_job_lifecycle_and_events(api: Api) -> None:
    body = api.upload().json()
    job_id, project_id = body["job"]["id"], body["project"]["id"]

    with api.db.session() as session:
        claimed = queue.claim_next(session)
        assert claimed is not None
        assert claimed.id == job_id
        assert claimed.status == "running"
        assert queue.claim_next(session) is None
        queue.report_progress(session, job_id, 0.4, "Tracking pitch")
        midi_id = add_asset(api, project_id, "alice", "midi", "mid", notes=[])
        queue.succeed(session, job_id, [midi_id])

    job = api.client.get(f"/api/jobs/{job_id}").json()
    assert job["status"] == "succeeded"
    assert job["progress"] == 1
    assert job["output_asset_ids"] == [midi_id]
    assert job["duration_ms"] is not None
    assert api.client.get("/api/projects").json()[0]["latest_job_status"] == "succeeded"

    with api.client.stream("GET", f"/api/jobs/{job_id}/events") as events:
        assert events.headers["content-type"].startswith("text/event-stream")
        lines = [line for line in events.iter_lines() if line.startswith("data: ")]
    assert json.loads(lines[-1].removeprefix("data: "))["status"] == "succeeded"


def test_failed_jobs_can_be_retried(api: Api) -> None:
    body = api.upload().json()
    with api.db.session() as session:
        claimed = queue.claim_next(session)
        assert claimed is not None
        queue.fail(session, claimed.id, "Could not decode the audio")
    failed = api.client.get(f"/api/jobs/{body['job']['id']}").json()
    assert failed["status"] == "failed"
    assert failed["error"] == "Could not decode the audio"

    retry = api.client.post(
        "/api/jobs",
        json={"tool": "audio_to_midi", "input": {"asset_id": body["asset"]["id"], "options": {}}},
    )
    assert retry.status_code == 201
    assert retry.json()["id"] != body["job"]["id"]


def test_stale_running_jobs_are_queued_again(api: Api) -> None:
    body = api.upload().json()
    with api.db.session() as session:
        assert queue.claim_next(session) is not None
        assert queue.requeue_stale(session, stale_seconds=3600) == 0
        assert queue.requeue_stale(session, stale_seconds=-1) == 1
        again = queue.claim_next(session)
        assert again is not None
        assert again.id == body["job"]["id"]
        assert again.attempts == 2


def test_rename_and_delete_project(api: Api) -> None:
    body = api.upload().json()
    project_id, asset_id = body["project"]["id"], body["asset"]["id"]
    renamed = api.client.patch(f"/api/projects/{project_id}", json={"name": "Hook idea"})
    assert renamed.json()["name"] == "Hook idea"
    assert api.client.patch(f"/api/projects/{project_id}", json={"name": ""}).status_code == 422

    folder = api.storage.path(f"alice/{project_id}")
    assert folder.exists()
    assert api.client.delete(f"/api/projects/{project_id}").status_code == 204
    assert not folder.exists()
    assert api.client.get(f"/api/assets/{asset_id}").status_code == 404
    with api.db.session() as session:
        assert queue.claim_next(session) is None


def test_oversized_content_length_is_rejected_early(api: Api) -> None:
    resp = api.client.post(
        "/api/uploads", content=b"x", headers={"Content-Length": "999999", "Content-Type": "x/y"}
    )
    assert resp.status_code == 413


def test_storage_keys_cannot_escape_the_root(tmp_path: Any) -> None:
    storage = FileStorage(tmp_path)
    with pytest.raises(StorageError):
        storage.path("../outside")
    with pytest.raises(StorageError):
        storage.path("/etc/passwd")


def test_migrations_match_the_models() -> None:
    database = Database("sqlite://")
    database.migrate()
    with database.engine.connect() as connection:
        diff = compare_metadata(MigrationContext.configure(connection), Base.metadata)
    assert diff == []
