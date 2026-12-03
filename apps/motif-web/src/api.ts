export interface User {
  sub: string
  email: string
  name: string | null
}

export type AssetKind = 'audio' | 'midi' | 'score'

export interface Asset {
  id: string
  project_id: string
  kind: AssetKind
  source: 'upload' | 'capture' | 'derived'
  format: string
  filename: string
  size_bytes: number
  parent_id: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export type JobTool = 'audio_to_midi' | 'midi_to_score' | 'convert_audio'
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

export interface Job {
  id: string
  project_id: string
  tool: JobTool
  status: JobStatus
  progress: number
  message: string
  input: { asset_id: string; options: Record<string, unknown> }
  output_asset_ids: string[]
  error: string | null
  duration_ms: number | null
  cost_usd: number
  created_at: string
  finished_at: string | null
}

export interface Project {
  id: string
  name: string
  created_at: string
  updated_at: string
}

export interface ProjectSummary extends Project {
  latest_job_status: JobStatus | null
}

export interface ProjectDetail extends Project {
  assets: Asset[]
  jobs: Job[]
}

export interface Capabilities {
  max_upload_bytes: number
  input_adapters: string[]
  output_adapters: string[]
  tools: { name: string; description: string; input_schema: unknown }[]
}

export interface MidiNote {
  id: string
  pitch: number
  start: number
  duration: number
  velocity: number
}

export interface MidiMetadata {
  tempo_bpm: number
  key: string
  time_signature: string
  length_beats: number
  duration_s: number
  notes: MidiNote[]
}

export interface UploadResult {
  project: Project
  asset: Asset
  job: Job | null
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`Request failed: ${status}`)
    this.status = status
  }
}

type UnauthorizedListener = () => void
const unauthorizedListeners = new Set<UnauthorizedListener>()

/** Called whenever an API request answers 401, so the app can return to the sign-in view. */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener)
  return () => unauthorizedListeners.delete(listener)
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const resp = await fetch(url, { credentials: 'same-origin', ...init })
  if (!resp.ok) {
    if (resp.status === 401) unauthorizedListeners.forEach((listener) => listener())
    throw new ApiError(resp.status)
  }
  return resp.status === 204 ? (undefined as T) : ((await resp.json()) as T)
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

/** Resolves to the signed-in user, or null when not authenticated. */
export async function fetchMe(): Promise<User | null> {
  const resp = await fetch('/api/me', { credentials: 'same-origin' })
  if (resp.status === 401) return null
  if (!resp.ok) throw new Error(`Unexpected response: ${resp.status}`)
  return (await resp.json()) as User
}

export async function logout(): Promise<void> {
  const resp = await fetch('/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  })
  if (!resp.ok) throw new Error(`Logout failed: ${resp.status}`)
}

export const fetchCapabilities = () => request<Capabilities>('/api/capabilities')

export const listProjects = async () => {
  const projects = await request<ProjectSummary[] | undefined>('/api/projects')
  return Array.isArray(projects) ? projects : []
}

export const getProject = (id: string) =>
  request<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}`)

export const renameProject = (id: string, name: string) =>
  request<Project>(`/api/projects/${encodeURIComponent(id)}`, jsonInit('PATCH', { name }))

export const deleteProject = (id: string) =>
  request<void>(`/api/projects/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })

export function uploadFile(file: Blob, filename: string, source: 'capture' | 'upload') {
  const body = new FormData()
  body.append('file', file, filename)
  body.append('source', source)
  return request<UploadResult>('/api/uploads', { method: 'POST', body })
}

export const createJob = (tool: JobTool, assetId: string, options: Record<string, unknown>) =>
  request<Job>('/api/jobs', jsonInit('POST', { tool, input: { asset_id: assetId, options } }))

export const getJob = (id: string) => request<Job>(`/api/jobs/${encodeURIComponent(id)}`)

export const jobEventsUrl = (id: string) => `/api/jobs/${encodeURIComponent(id)}/events`

export const assetContentUrl = (id: string, download = false) =>
  `/api/assets/${encodeURIComponent(id)}/content${download ? '?download=1' : ''}`
