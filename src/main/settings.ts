import { app } from 'electron'
import { join } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { JiraView, Settings } from '../shared/types'

export const DEFAULT_SETTINGS: Settings = {
  toggl: { projectByJiraKey: {}, defaultMinutes: 30 },
  jiraViews: [
    { id: 'da-fare', name: 'Da fare', mode: 'exclude', statuses: ['Developed', 'Merge request'], changedThisWeek: false, projects: [] },
    { id: 'fatto', name: 'Fatto (settimana)', mode: 'include', statuses: ['Verified'], changedThisWeek: true, projects: [] },
    { id: 'tutto', name: 'Tutto', mode: 'exclude', statuses: [], changedThisWeek: false, projects: [] }
  ],
  claude: {
    defaultFolder: '',
    defaultPrompt: '{url}',
    projects: [
      { key: 'MGWD', folder: '', prompt: '/wj-story {key}' },
      { key: 'APCUP', folder: '', prompt: '/asuit-story {key}' }
    ]
  }
}

const file = (): string => join(app.getPath('userData'), 'settings.json')

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => x.trim()).filter(Boolean) : []
}

function sanitizeViews(raw: any): JiraView[] {
  if (!Array.isArray(raw)) return structuredClone(DEFAULT_SETTINGS.jiraViews)
  const seen = new Set<string>()
  const views: JiraView[] = []
  raw.forEach((v: any, i: number) => {
    const name = typeof v?.name === 'string' ? v.name.trim() : ''
    if (!name) return
    let id = typeof v?.id === 'string' && v.id ? v.id : `vista-${i}`
    while (seen.has(id)) id += '-'
    seen.add(id)
    views.push({ id, name, mode: v.mode === 'include' ? 'include' : 'exclude', statuses: strList(v.statuses ?? v.excludedStatuses), changedThisWeek: v.changedThisWeek === true, projects: strList(v.projects).map((p) => p.toUpperCase()) })
  })
  return views.length ? views : structuredClone(DEFAULT_SETTINGS.jiraViews)
}

function sanitize(raw: any): Settings {
  const c = raw?.claude ?? {}
  const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d)
  const tg = raw?.toggl ?? {}
  const map: Record<string, number> = {}
  for (const [k, v] of Object.entries(tg.projectByJiraKey ?? {})) {
    const key = k.trim().toUpperCase()
    if (/^[A-Z][A-Z0-9_]*$/.test(key) && Number.isInteger(v) && (v as number) > 0) map[key] = v as number
  }
  const dm = Number(tg.defaultMinutes)
  return {
    toggl: { projectByJiraKey: map, defaultMinutes: Number.isInteger(dm) && dm >= 5 && dm <= 480 ? dm : 30 },
    jiraViews: sanitizeViews(raw?.jiraViews),
    claude: {
      defaultFolder: str(c.defaultFolder, ''),
      defaultPrompt: str(c.defaultPrompt, DEFAULT_SETTINGS.claude.defaultPrompt),
      projects: Array.isArray(c.projects)
        ? c.projects
            .map((p: any) => ({ key: str(p?.key, '').trim().toUpperCase(), folder: str(p?.folder, '').trim(), prompt: str(p?.prompt, '') }))
            .filter((p: { key: string }) => /^[A-Z][A-Z0-9_]*$/.test(p.key))
        : DEFAULT_SETTINGS.claude.projects
    }
  }
}

export function loadSettings(): Settings {
  try {
    return sanitize(JSON.parse(readFileSync(file(), 'utf8')))
  } catch {
    return structuredClone(DEFAULT_SETTINGS)
  }
}

export function saveSettings(input: unknown): Settings {
  const clean = sanitize(input)
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file(), JSON.stringify(clean, null, 2), 'utf8')
  return clean
}
