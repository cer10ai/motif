from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from cer10ai_motif_api.db import Asset, Job, Project

JobStatus = Literal["queued", "running", "succeeded", "failed"]


class AssetOut(BaseModel):
    id: str
    project_id: str
    kind: Literal["audio", "midi", "score"]
    source: str
    format: str
    filename: str
    size_bytes: int
    parent_id: str | None
    metadata: dict[str, Any]
    created_at: datetime

    @classmethod
    def of(cls, asset: Asset) -> "AssetOut":
        return cls(
            id=asset.id,
            project_id=asset.project_id,
            kind=asset.kind,  # pyright: ignore[reportArgumentType]
            source=asset.source,
            format=asset.format,
            filename=asset.filename,
            size_bytes=asset.size_bytes,
            parent_id=asset.parent_id,
            metadata=asset.meta,
            created_at=asset.created_at,
        )


class JobInput(BaseModel):
    asset_id: str
    options: dict[str, Any] = Field(default_factory=dict[str, Any])


class JobCreate(BaseModel):
    tool: str
    input: JobInput


class JobOut(BaseModel):
    id: str
    project_id: str
    tool: str
    status: JobStatus
    progress: float
    message: str
    input: dict[str, Any]
    output_asset_ids: list[str]
    error: str | None
    duration_ms: int | None
    cost_usd: float
    created_at: datetime
    finished_at: datetime | None

    @classmethod
    def of(cls, job: Job) -> "JobOut":
        return cls(
            id=job.id,
            project_id=job.project_id,
            tool=job.tool,
            status=job.status,  # pyright: ignore[reportArgumentType]
            progress=job.progress,
            message=job.message,
            input=job.input,
            output_asset_ids=(job.output or {}).get("asset_ids", []),
            error=job.error,
            duration_ms=job.duration_ms,
            cost_usd=job.cost_usd,
            created_at=job.created_at,
            finished_at=job.finished_at,
        )


class ProjectOut(BaseModel):
    id: str
    name: str
    created_at: datetime
    updated_at: datetime
    latest_job_status: JobStatus | None = None

    @classmethod
    def of(cls, project: Project, latest_job_status: str | None = None) -> "ProjectOut":
        return cls(
            id=project.id,
            name=project.name,
            created_at=project.created_at,
            updated_at=project.updated_at,
            latest_job_status=latest_job_status,  # pyright: ignore[reportArgumentType]
        )


class ProjectDetail(ProjectOut):
    assets: list[AssetOut]
    jobs: list[JobOut]


class ProjectUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class UploadOut(BaseModel):
    project: ProjectOut
    asset: AssetOut
    job: JobOut | None


class ToolOut(BaseModel):
    name: str
    description: str
    input_schema: dict[str, Any]


class CapabilitiesOut(BaseModel):
    max_upload_bytes: int
    input_adapters: list[str]
    output_adapters: list[str]
    tools: list[ToolOut]
