import type {
  TogglCreateInput,
  TogglEntry,
  TogglMeta,
  TogglToday,
  TogglUpdateInput
} from '../../shared/types'
import { getCredential } from '../credentials'

const BASE = 'https://api.track.toggl.com/api/v9'

interface RawEntry {
  id: number
  workspace_id: number
  project_id?: number | null
  description?: string | null
  duration: number
  start: string
  stop?: string | null
  tag_ids?: number[] | null
  tags?: string[] | null
}

async function api<T>(account: string, method: string, path: string, body?: unknown): Promise<T> {
  const auth = Buffer.from(`${getCredential('toggl', 'token', account)}:api_token`).toString('base64')
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  if (!res.ok) {
    if (res.status === 429) throw new Error('Toggl: troppe richieste (rate limit), riprova tra un minuto')
    throw new Error(`Toggl ${res.status}: ${(await res.text()).slice(0, 200)}`)
  }
  return (await res.json()) as T
}

function mapEntry(e: RawEntry): TogglEntry {
  const now = Math.floor(Date.now() / 1000)
  const running = e.duration < 0 // timer in corso: duration = -(epoch di start)
  return {
    id: e.id,
    description: e.description ?? '',
    seconds: running ? now + e.duration : e.duration,
    running,
    startMs: new Date(e.start).getTime(),
    stopMs: running || !e.stop ? null : new Date(e.stop).getTime(),
    workspaceId: e.workspace_id,
    projectId: e.project_id ?? null,
    tagIds: e.tag_ids ?? [],
    tagNames: e.tags ?? []
  }
}

export async function fetchTogglToday(account: string): Promise<TogglToday> {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  const qs = new URLSearchParams({ start_date: start.toISOString(), end_date: end.toISOString() })
  const raw = await api<RawEntry[]>(account, 'GET', `/me/time_entries?${qs}`)
  const entries = raw.map(mapEntry)
  return {
    totalSeconds: entries.reduce((s, e) => s + e.seconds, 0),
    runningEntry: entries.find((e) => e.running) ?? null,
    entries
  }
}

// --- progetti e tag: cache in memoria, ricaricati solo su richiesta esplicita (rate limit) ---
const metaCache = new Map<string, { at: number; data: TogglMeta }>()
const META_TTL_MS = 30 * 60_000

export async function fetchTogglMeta(account: string, force: boolean): Promise<TogglMeta> {
  const cached = metaCache.get(account)
  if (!force && cached && Date.now() - cached.at < META_TTL_MS) return cached.data
  const [me, projects, tags] = await Promise.all([
    api<{ default_workspace_id: number }>(account, 'GET', '/me'),
    api<any[]>(account, 'GET', '/me/projects'),
    api<any[]>(account, 'GET', '/me/tags')
  ])
  const data: TogglMeta = {
    workspaceId: me.default_workspace_id,
    projects: (projects ?? [])
      .filter((p) => p.active !== false)
      .map((p) => ({ id: p.id, name: p.name, color: p.color ?? '#888888', billable: !!p.billable, workspaceId: p.workspace_id }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    tags: (tags ?? []).map((t) => ({ id: t.id, name: t.name, workspaceId: t.workspace_id })).sort((a, b) => a.name.localeCompare(b.name))
  }
  metaCache.set(account, { at: Date.now(), data })
  return data
}

// --- scritture ---
const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0
const iso = (ms: number): string => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')

function validate(i: { description: string; startMs: number; stopMs: number | null; projectId: number | null; tagIds: number[] }, stopRequired: boolean): void {
  if (typeof i.description !== 'string' || i.description.length > 2000) throw new Error('Descrizione non valida')
  if (!Number.isFinite(i.startMs)) throw new Error('Inizio non valido')
  if (i.stopMs == null) {
    if (stopRequired) throw new Error('Fine non valida')
  } else if (!Number.isFinite(i.stopMs) || i.stopMs <= i.startMs) {
    throw new Error('La fine deve essere dopo l\'inizio')
  }
  if (i.projectId != null && !isId(i.projectId)) throw new Error('Progetto non valido')
  if (!Array.isArray(i.tagIds) || !i.tagIds.every(isId)) throw new Error('Tag non validi')
}

export async function createTogglEntry(account: string, input: TogglCreateInput): Promise<TogglEntry> {
  validate(input, true)
  const meta = await fetchTogglMeta(account, false)
  const project = input.projectId ? meta.projects.find((p) => p.id === input.projectId) : undefined
  const body = {
    created_with: 'cele_dashboard',
    workspace_id: project?.workspaceId ?? meta.workspaceId,
    description: input.description,
    start: iso(input.startMs),
    stop: iso(input.stopMs),
    duration: Math.round((input.stopMs - input.startMs) / 1000),
    billable: project?.billable ?? false,
    ...(input.projectId ? { project_id: input.projectId } : {}),
    tag_ids: input.tagIds
  }
  return mapEntry(await api<RawEntry>(account, 'POST', `/workspaces/${body.workspace_id}/time_entries`, body))
}

export async function updateTogglEntry(account: string, input: TogglUpdateInput): Promise<TogglEntry> {
  if (!isId(input.id) || !isId(input.workspaceId)) throw new Error('Entry non valida')
  validate(input, false)
  const running = input.stopMs == null
  const path = `/workspaces/${input.workspaceId}/time_entries/${input.id}`
  const body = {
    description: input.description,
    start: iso(input.startMs),
    ...(running ? { duration: -Math.floor(input.startMs / 1000) } : { stop: iso(input.stopMs as number), duration: Math.round(((input.stopMs as number) - input.startMs) / 1000) }),
    project_id: input.projectId,
    tag_ids: input.tagIds,
    ...(input.billable === undefined ? {} : { billable: input.billable })
  }
  let raw = await api<RawEntry>(account, 'PUT', path, body)

  // Se Toggl non ha sostituito i tag come richiesto, allinea con add/delete espliciti.
  const wanted = new Set(input.tagIds)
  const got = new Set(raw.tag_ids ?? [])
  const toAdd = [...wanted].filter((t) => !got.has(t))
  const toDel = [...got].filter((t) => !wanted.has(t))
  if (toDel.length) raw = await api<RawEntry>(account, 'PUT', path, { tag_ids: toDel, tag_action: 'delete' })
  if (toAdd.length) raw = await api<RawEntry>(account, 'PUT', path, { tag_ids: toAdd, tag_action: 'add' })
  return mapEntry(raw)
}
