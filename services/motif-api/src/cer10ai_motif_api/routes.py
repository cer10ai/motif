import asyncio
from collections.abc import AsyncIterator, Iterator
from datetime import UTC, datetime
from typing import Annotated, Any

import anyio.to_thread
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from cer10ai_motif_api import jobs as queue
from cer10ai_motif_api.adapters import input_adapter, output_adapter
from cer10ai_motif_api.auth import User, current_user
from cer10ai_motif_api.db import Asset, Database, Job, Project, new_id, utcnow
from cer10ai_motif_api.schemas import (
    AssetOut,
    CapabilitiesOut,
    JobCreate,
    JobOut,
    ProjectDetail,
    ProjectOut,
    ProjectUpdate,
    ToolOut,
    UploadOut,
)
from cer10ai_motif_api.settings import Settings
from cer10ai_motif_api.storage import (
    FileStorage,
    TooLargeError,
    project_prefix,
    safe_filename,
    storage_key,
)
from cer10ai_motif_api.tools import TOOLS

router = APIRouter(prefix="/api")

MEDIA_TYPES = {
    "wav": "audio/wav",
    "mp3": "audio/mpeg",
    "m4a": "audio/mp4",
    "mp4": "audio/mp4",
    "aac": "audio/aac",
    "webm": "audio/webm",
    "ogg": "audio/ogg",
    "mid": "audio/midi",
    "pdf": "application/pdf",
    "musicxml": "application/vnd.recordare.musicxml+xml",
}
TERMINAL = ("succeeded", "failed")
SSE_POLL_SECONDS = 0.5
SSE_KEEPALIVE_SECONDS = 15
SSE_MAX_SECONDS = 15 * 60


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_db(request: Request) -> Iterator[Session]:
    database: Database = request.app.state.db
    yield from database.dependency()


def get_storage(request: Request) -> FileStorage:
    return request.app.state.storage


SettingsDep = Annotated[Settings, Depends(get_settings)]
SessionDep = Annotated[Session, Depends(get_db)]
StorageDep = Annotated[FileStorage, Depends(get_storage)]
UserDep = Annotated[User, Depends(current_user)]


def owned_project(session: Session, user: User, project_id: str) -> Project:
    project = session.scalars(
        select(Project).where(Project.id == project_id, Project.user_id == user.sub)
    ).first()
    if project is None:
        raise HTTPException(404, "Project not found")
    return project


def owned_asset(session: Session, user: User, asset_id: str) -> Asset:
    asset = session.scalars(
        select(Asset).where(Asset.id == asset_id, Asset.user_id == user.sub)
    ).first()
    if asset is None:
        raise HTTPException(404, "Asset not found")
    return asset


def create_job(
    session: Session,
    settings: Settings,
    user: User,
    *,
    tool: str,
    asset: Asset,
    options: dict[str, Any],
) -> tuple[Job, bool]:
    spec = TOOLS.get(tool)
    if spec is None:
        raise HTTPException(422, f"Unknown tool: {tool}")
    if asset.kind != spec.input_kind:
        raise HTTPException(422, f"{tool} needs a {spec.input_kind} asset")
    try:
        normalized = spec.options_model.model_validate(options).model_dump()
    except ValidationError as exc:
        raise HTTPException(422, exc.errors(include_url=False, include_context=False)) from exc
    try:
        return queue.enqueue(
            session,
            user_id=user.sub,
            project_id=asset.project_id,
            tool=tool,
            tool_input={"asset_id": asset.id, "options": normalized},
            max_active=settings.max_active_jobs,
        )
    except queue.TooManyJobsError as exc:
        raise HTTPException(429, "Too many jobs are running; try again shortly") from exc


@router.get("/capabilities")
def capabilities(settings: SettingsDep, _user: UserDep) -> CapabilitiesOut:
    return CapabilitiesOut(
        max_upload_bytes=settings.max_upload_bytes,
        input_adapters=settings.input_adapter_ids,
        output_adapters=settings.output_adapter_ids,
        tools=[
            ToolOut(name=t.name, description=t.description, input_schema=t.schema())
            for t in TOOLS.values()
        ],
    )


@router.get("/projects")
def list_projects(session: SessionDep, user: UserDep) -> list[ProjectOut]:
    projects = session.scalars(
        select(Project).where(Project.user_id == user.sub).order_by(Project.created_at.desc())
    ).all()
    latest: dict[str, str] = {}
    if projects:
        rows = session.execute(
            select(Job.project_id, Job.status)
            .where(Job.user_id == user.sub, Job.project_id.in_([p.id for p in projects]))
            .order_by(Job.created_at)
        )
        latest = {project_id: status for project_id, status in rows}
    return [ProjectOut.of(p, latest.get(p.id)) for p in projects]


@router.get("/projects/{project_id}")
def get_project(project_id: str, session: SessionDep, user: UserDep) -> ProjectDetail:
    project = owned_project(session, user, project_id)
    jobs = list(project.jobs)
    return ProjectDetail(
        **ProjectOut.of(project, jobs[0].status if jobs else None).model_dump(),
        assets=[AssetOut.of(a) for a in project.assets],
        jobs=[JobOut.of(j) for j in jobs],
    )


@router.patch("/projects/{project_id}")
def rename_project(
    project_id: str, body: ProjectUpdate, session: SessionDep, user: UserDep
) -> ProjectOut:
    project = owned_project(session, user, project_id)
    project.name = body.name.strip() or project.name
    project.updated_at = utcnow()
    session.commit()
    return ProjectOut.of(project)


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(
    project_id: str, session: SessionDep, storage: StorageDep, user: UserDep
) -> Response:
    project = owned_project(session, user, project_id)
    session.delete(project)
    session.commit()
    storage.delete_prefix(project_prefix(user.sub, project_id))
    return Response(status_code=204)


@router.post("/uploads", status_code=201)
def upload(
    session: SessionDep,
    settings: SettingsDep,
    storage: StorageDep,
    user: UserDep,
    file: Annotated[UploadFile, File()],
    source: Annotated[str, Form()] = "upload",
    project_id: Annotated[str | None, Form()] = None,
    name: Annotated[str | None, Form(max_length=200)] = None,
) -> UploadOut:
    adapter = input_adapter(settings, source)
    filename = safe_filename(file.filename or "", "recording")
    head = file.file.read(16)
    file.file.seek(0)
    if not head:
        raise HTTPException(422, "The file is empty")
    spec = adapter.classify(filename, head)

    if project_id:
        project = owned_project(session, user, project_id)
    else:
        label = name.strip() if name and name.strip() else None
        stamp = datetime.now(UTC).strftime("%Y-%m-%d %H:%M")
        project = Project(user_id=user.sub, name=label or f"Take {stamp}")
        session.add(project)
        session.flush()

    asset_id = new_id()
    key = storage_key(user.sub, project.id, asset_id, filename)
    try:
        size, digest = storage.save_stream(key, file.file, settings.max_upload_bytes)
    except TooLargeError as exc:
        session.rollback()
        raise HTTPException(413, "The file is too large") from exc
    asset = Asset(
        id=asset_id,
        user_id=user.sub,
        project_id=project.id,
        kind=spec.kind,
        source=adapter.id,
        format=spec.format,
        filename=filename,
        storage_key=key,
        size_bytes=size,
        sha256=digest,
        meta={},
    )
    session.add(asset)
    try:
        # One transaction: the asset and its first job exist together or not at all.
        session.flush()
        job, _ = create_job(session, settings, user, tool="audio_to_midi", asset=asset, options={})
    except BaseException:
        session.rollback()
        storage.delete_prefix(f"{project_prefix(user.sub, project.id)}/{asset_id}")
        raise
    return UploadOut(
        project=ProjectOut.of(project, job.status), asset=AssetOut.of(asset), job=JobOut.of(job)
    )


@router.post("/jobs", status_code=201)
def post_job(
    body: JobCreate, response: Response, session: SessionDep, settings: SettingsDep, user: UserDep
) -> JobOut:
    asset = owned_asset(session, user, body.input.asset_id)
    job, created = create_job(
        session, settings, user, tool=body.tool, asset=asset, options=body.input.options
    )
    if not created:
        response.status_code = 200
    return JobOut.of(job)


def _owned_job(session: Session, user_id: str, job_id: str) -> Job | None:
    return session.scalars(select(Job).where(Job.id == job_id, Job.user_id == user_id)).first()


@router.get("/jobs/{job_id}")
def get_job(job_id: str, session: SessionDep, user: UserDep) -> JobOut:
    job = _owned_job(session, user.sub, job_id)
    if job is None:
        raise HTTPException(404, "Job not found")
    return JobOut.of(job)


@router.get("/jobs/{job_id}/events")
async def job_events(job_id: str, request: Request, user: UserDep) -> StreamingResponse:
    database: Database = request.app.state.db

    def load() -> JobOut | None:
        with database.session() as session:
            job = _owned_job(session, user.sub, job_id)
            return JobOut.of(job) if job else None

    if await anyio.to_thread.run_sync(load) is None:
        raise HTTPException(404, "Job not found")

    async def stream() -> AsyncIterator[str]:
        last: tuple[str, float, str] | None = None
        quiet = 0.0
        elapsed = 0.0
        while elapsed < SSE_MAX_SECONDS and not await request.is_disconnected():
            job = await anyio.to_thread.run_sync(load)
            if job is None:
                return
            state = (job.status, job.progress, job.message)
            if state != last:
                last, quiet = state, 0.0
                yield f"data: {job.model_dump_json()}\n\n"
            elif quiet >= SSE_KEEPALIVE_SECONDS:
                quiet = 0.0
                yield ": keepalive\n\n"
            if job.status in TERMINAL:
                return
            await asyncio.sleep(SSE_POLL_SECONDS)
            quiet += SSE_POLL_SECONDS
            elapsed += SSE_POLL_SECONDS

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/assets/{asset_id}")
def get_asset(asset_id: str, session: SessionDep, user: UserDep) -> AssetOut:
    return AssetOut.of(owned_asset(session, user, asset_id))


@router.get("/assets/{asset_id}/content")
def asset_content(
    asset_id: str,
    session: SessionDep,
    settings: SettingsDep,
    storage: StorageDep,
    user: UserDep,
    download: bool = False,
) -> Response:
    asset = owned_asset(session, user, asset_id)
    path = storage.path(asset.storage_key)
    if not path.is_file():
        raise HTTPException(404, "File not found")
    adapter = output_adapter(settings, "download")
    media_type = MEDIA_TYPES.get(asset.format, "application/octet-stream")
    return adapter.deliver(asset, path, media_type, attachment=download)
