from pathlib import Path
from typing import Any

import pytest
from cer10ai_motif_api import jobs as queue
from cer10ai_motif_api.db import Asset, Database, Job, Project
from cer10ai_motif_api.storage import FileStorage, storage_key
from cer10ai_motif_api.tools import TOOLS
from sqlalchemy import select

from cer10ai_motif_workers.handlers import HANDLERS
from cer10ai_motif_workers.runner import Runner

from .conftest import needs_ffmpeg
from .synth import melody, write_wav


class Env:
    def __init__(self, tmp_path: Path) -> None:
        self.database = Database("sqlite://")
        self.database.migrate()
        self.storage = FileStorage(tmp_path / "storage")
        self.runner = Runner(self.database, self.storage)
        with self.database.session() as session:
            project = Project(user_id="alice", name="Take")
            session.add(project)
            session.commit()
            self.project_id = project.id

    def add_asset(self, kind: str, fmt: str, data: bytes, parent: str | None = None) -> str:
        with self.database.session() as session:
            asset = Asset(
                user_id="alice",
                project_id=self.project_id,
                kind=kind,
                source="upload",
                format=fmt,
                filename=f"take.{fmt}",
                storage_key="",
                size_bytes=len(data),
                sha256="0" * 64,
                parent_id=parent,
                meta={},
            )
            session.add(asset)
            session.flush()
            asset.storage_key = storage_key("alice", self.project_id, asset.id, asset.filename)
            path = self.storage.path(asset.storage_key)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            session.commit()
            return asset.id

    def enqueue(self, tool: str, asset_id: str, options: dict[str, Any] | None = None) -> str:
        spec = TOOLS[tool]
        normalized = spec.options_model.model_validate(options or {}).model_dump()
        with self.database.session() as session:
            job, _ = queue.enqueue(
                session,
                user_id="alice",
                project_id=self.project_id,
                tool=tool,
                tool_input={"asset_id": asset_id, "options": normalized},
                max_active=10,
            )
            return job.id

    def job(self, job_id: str) -> Job:
        with self.database.session() as session:
            return session.get_one(Job, job_id)

    def asset(self, asset_id: str) -> Asset:
        with self.database.session() as session:
            return session.get_one(Asset, asset_id)


@pytest.fixture
def env(tmp_path: Path) -> Env:
    return Env(tmp_path)


def wav_bytes(tmp_path: Path) -> bytes:
    return write_wav(tmp_path / "sung.wav", melody([60, 62, 64, 67], 0.2)).read_bytes()


def test_handlers_cover_exactly_the_tools_the_api_offers() -> None:
    assert set(HANDLERS) == set(TOOLS)


def test_an_empty_queue_is_not_an_error(env: Env) -> None:
    assert env.runner.run_once() is False


@needs_ffmpeg
def test_transcribe_then_export_a_score_and_audio(env: Env, tmp_path: Path) -> None:
    audio_id = env.add_asset("audio", "wav", wav_bytes(tmp_path))
    job_id = env.enqueue("audio_to_midi", audio_id, {"tempo_bpm": 120, "quantize": "1/8"})

    assert env.runner.run_once() is True
    job = env.job(job_id)
    assert job.status == "succeeded"
    assert job.progress == 1
    assert job.duration_ms is not None
    assert job.cost_usd == 0
    midi_id, normalized_id = (job.output or {})["asset_ids"]

    midi = env.asset(midi_id)
    assert (midi.kind, midi.format, midi.source, midi.parent_id) == (
        "midi",
        "mid",
        "derived",
        audio_id,
    )
    assert [n["pitch"] for n in midi.meta["notes"]] == [60, 62, 64, 67]
    assert midi.meta["tempo_bpm"] == 120
    assert midi.filename == "take.mid"
    assert env.storage.path(midi.storage_key).read_bytes().startswith(b"MThd")

    normalized = env.asset(normalized_id)
    assert normalized.kind == "audio"
    assert 0 < len(normalized.meta["peaks"]) <= 400

    score_job = env.enqueue("midi_to_score", midi_id, {"title": "Take"})
    env.runner.run_once()
    pdf_id, xml_id = (env.job(score_job).output or {})["asset_ids"]
    assert env.asset(pdf_id).meta["format"] == "pdf"
    assert env.storage.path(env.asset(pdf_id).storage_key).read_bytes().startswith(b"%PDF")
    assert env.asset(xml_id).format == "musicxml"

    mp3_job = env.enqueue("convert_audio", audio_id, {"format": "mp3"})
    env.runner.run_once()
    (mp3_id,) = (env.job(mp3_job).output or {})["asset_ids"]
    assert env.asset(mp3_id).filename == "take.mp3"


@needs_ffmpeg
def test_retranscribing_reuses_the_normalized_audio(env: Env, tmp_path: Path) -> None:
    audio_id = env.add_asset("audio", "wav", wav_bytes(tmp_path))
    first = env.enqueue("audio_to_midi", audio_id, {"tempo_bpm": 120})
    env.runner.run_once()
    second = env.enqueue("audio_to_midi", audio_id, {"tempo_bpm": 90})
    env.runner.run_once()

    first_midi, first_normalized = (env.job(first).output or {})["asset_ids"]
    second_midi, second_normalized = (env.job(second).output or {})["asset_ids"]
    assert second_normalized == first_normalized
    assert second_midi != first_midi
    with env.database.session() as session:
        kinds = [a.kind for a in session.scalars(select(Asset).where(Asset.parent_id == audio_id))]
    assert sorted(kinds) == ["audio", "midi", "midi"]


@needs_ffmpeg
def test_bad_input_fails_the_job_with_a_readable_message(env: Env) -> None:
    audio_id = env.add_asset("audio", "wav", b"RIFF" + b"\x00" * 64)
    job_id = env.enqueue("audio_to_midi", audio_id)
    env.runner.run_once()
    job = env.job(job_id)
    assert job.status == "failed"
    assert job.error


def test_missing_input_asset_fails_the_job(env: Env, tmp_path: Path) -> None:
    audio_id = env.add_asset("audio", "wav", b"RIFF")
    job_id = env.enqueue("audio_to_midi", audio_id)
    env.storage.path(env.asset(audio_id).storage_key).unlink()
    env.runner.run_once()
    job = env.job(job_id)
    assert job.status == "failed"
    assert job.error == "The input file no longer exists"


def test_unexpected_errors_do_not_leak_details(env: Env) -> None:
    def boom(*_args: Any) -> list[Any]:
        raise RuntimeError("secret internal path /srv/x")

    runner = Runner(env.database, env.storage, handlers={"audio_to_midi": boom})
    audio_id = env.add_asset("audio", "wav", b"RIFF")
    job_id = env.enqueue("audio_to_midi", audio_id)
    runner.run_once()
    job = env.job(job_id)
    assert job.status == "failed"
    assert "secret" not in (job.error or "")


def test_tool_option_schemas_match_the_api(env: Env) -> None:
    from cer10ai_motif_workers import models

    pairs = {
        "audio_to_midi": models.TranscribeOptions,
        "midi_to_score": models.ScoreOptions,
        "convert_audio": models.ConvertOptions,
    }
    for name, worker_model in pairs.items():
        api_props = TOOLS[name].options_model.model_json_schema()["properties"]
        worker_props = worker_model.model_json_schema()["properties"]
        assert set(api_props) == set(worker_props), name
        for field, schema in api_props.items():
            assert schema.get("enum") == worker_props[field].get("enum"), (name, field)
