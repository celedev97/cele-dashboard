export interface JiraIssue {
  key: string
  summary: string
  status: string
  statusCategory: string
  priority: string
  type: string
  project: string
  url: string
  /** true se lo stato e' cambiato da lunedi' di questa settimana */
  statusChangedThisWeek: boolean
}

export interface TogglEntry {
  id: number
  description: string
  seconds: number
  running: boolean
  /** epoch ms */
  startMs: number
  /** epoch ms, null se il timer e' in corso */
  stopMs: number | null
  workspaceId: number
  projectId: number | null
  tagIds: number[]
  tagNames: string[]
}

export interface TogglProject {
  id: number
  name: string
  color: string
  billable: boolean
  workspaceId: number
}

export interface TogglTag {
  id: number
  name: string
  workspaceId: number
}

export interface TogglMeta {
  workspaceId: number
  projects: TogglProject[]
  tags: TogglTag[]
}

export interface TogglCreateInput {
  description: string
  startMs: number
  stopMs: number
  projectId: number | null
  tagIds: number[]
}

export interface TogglUpdateInput {
  id: number
  workspaceId: number
  description: string
  startMs: number
  /** null = timer in corso */
  stopMs: number | null
  projectId: number | null
  tagIds: number[]
  /** da passare solo quando cambia il progetto */
  billable?: boolean
}

export interface TogglToday {
  totalSeconds: number
  runningEntry: TogglEntry | null
  entries: TogglEntry[]
}

export interface PullRequest {
  number: number
  title: string
  url: string
  repo: string
  isDraft: boolean
  reviewDecision: string | null
  checks: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'ERROR' | 'NONE'
  mergeable: string
  updatedAt: string
  author: string
}

export interface PullRequests {
  mine: PullRequest[]
  reviewRequested: PullRequest[]
}

/** Risultato di una sezione: dati oppure errore (una sezione che fallisce non blocca le altre). */
export type Section<T> = { ok: true; data: T } | { ok: false; error: string }

export interface DashboardApi {
  jira: () => Promise<Section<JiraIssue[]>>
  toggl: () => Promise<Section<TogglToday>>
  prs: () => Promise<Section<PullRequests>>
  openExternal: (url: string) => Promise<void>
  togglMeta: (force: boolean) => Promise<Section<TogglMeta>>
  togglCreate: (input: TogglCreateInput) => Promise<Section<TogglEntry>>
  togglUpdate: (input: TogglUpdateInput) => Promise<Section<TogglEntry>>
  getSettings: () => Promise<Settings>
  saveSettings: (settings: Settings) => Promise<Section<Settings>>
  pickFolder: () => Promise<string | null>
  openInClaude: (issue: ClaudeIssueRef) => Promise<Section<null>>
}

/** Regola per progetto Jira (prefisso della chiave, es. MGWD). Campo vuoto = usa il default. */
export interface ProjectRule {
  key: string
  folder: string
  prompt: string
}

export interface ClaudeSettings {
  defaultFolder: string
  /** Placeholder: {key} {url} {summary} */
  defaultPrompt: string
  projects: ProjectRule[]
}

/** Vista Jira (preset di filtri mostrato nella sidebar). */
export interface JiraView {
  id: string
  name: string
  /** exclude: nasconde gli stati elencati; include: mostra solo quelli elencati (lista vuota = tutti) */
  mode: 'exclude' | 'include'
  statuses: string[]
  /** mostra solo issue con un cambio di stato questa settimana */
  changedThisWeek: boolean
  /** vuoto = tutti i progetti */
  projects: string[]
}

export interface TogglSettings {
  /** prefisso chiave Jira (es. MGWD) -> id progetto Toggl */
  projectByJiraKey: Record<string, number>
  /** durata della entry creata col drag&drop da Jira */
  defaultMinutes: number
}

export interface Settings {
  toggl: TogglSettings
  claude: ClaudeSettings
  jiraViews: JiraView[]
}

export interface ClaudeIssueRef {
  key: string
  summary: string
}
