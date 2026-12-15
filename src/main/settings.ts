import { app } from 'electron'
import { join } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { CardId, JiraView, LayoutSegment, Settings } from '../shared/types'

const CARD_IDS: CardId[] = ['jira', 'prMine', 'prReview']
const DEFAULT_LAYOUT: LayoutSegment[] = [{ cols: [['jira', 'prReview'], ['prMine']] }]

/** Ogni card compare una sola volta; quelle mancanti tornano in fondo, quelle ignote sono scartate. */
function sanitizeLayout(raw: unknown): LayoutSegment[] {
  if (!Array.isArray(raw)) return structuredClone(DEFAULT_LAYOUT)
  const used = new Set<CardId>()
  const take = (v: unknown): CardId | null => (CARD_IDS.includes(v as CardId) && !used.has(v as CardId) ? (used.add(v as CardId), v as CardId) : null)
  const out: LayoutSegment[] = []
  for (const s of raw as any[]) {
    if (s && typeof s === 'object' && 'full' in s) {
      const id = take(s.full)
      if (id) out.push({ full: id })
    } else if (Array.isArray(s?.cols) && s.cols.length === 2) {
      const c = s.cols.map((col: unknown) => (Array.isArray(col) ? col.map(take).filter((x): x is CardId => x !== null) : []))
      if (c[0].length + c[1].length) out.push({ cols: [c[0], c[1]] })
    }
  }
  const missing = CARD_IDS.filter((id) => !used.has(id))
  if (missing.length) out.push({ cols: [missing, []] })
  return out
}

export const DEFAULT_SETTINGS: Settings = {
  layout: DEFAULT_LAYOUT,
  toggl: { projectByJiraKey: {}, defaultMinutes: 30 },
  jiraViews: [
    { id: 'da-fare', icon: '📋', name: 'Da fare', mode: 'exclude', statuses: ['Developed', 'Merge request'], changedThisWeek: false, projects: [] },
    { id: 'fatto', icon: '✅', name: 'Fatto (settimana)', mode: 'include', statuses: ['Verified'], changedThisWeek: true, projects: [] },
    { id: 'tutto', icon: '🗂', name: 'Tutto', mode: 'exclude', statuses: [], changedThisWeek: false, projects: [] }
  ],
  claude: {
    defaultFolder: '',
    defaultPrompt: '{url}',
    defaultPrPrompt: '{url}',
    projects: [
      { key: 'MGWD', folder: '', prompt: '/wj-story {key}', prPrompt: '/wj-review {key}' },
      { key: 'APCUP', folder: '', prompt: '/asuit-story {key}', prPrompt: '' }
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
    views.push({ id, name, mode: v.mode === 'include' ? 'include' : 'exclude', statuses: strList(v.statuses ?? v.excludedStatuses), changedThisWeek: v.changedThisWeek === true, icon: typeof v.icon === 'string' ? Array.from(v.icon.trim()).slice(0, 2).join('') : '', projects: strList(v.projects).map((p) => p.toUpperCase()) })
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
    layout: sanitizeLayout(raw?.layout),
    toggl: { projectByJiraKey: map, defaultMinutes: Number.isInteger(dm) && dm >= 5 && dm <= 480 ? dm : 30 },
    jiraViews: sanitizeViews(raw?.jiraViews),
    claude: {
      defaultFolder: str(c.defaultFolder, ''),
      defaultPrompt: str(c.defaultPrompt, DEFAULT_SETTINGS.claude.defaultPrompt),
      defaultPrPrompt: str(c.defaultPrPrompt, DEFAULT_SETTINGS.claude.defaultPrPrompt),
      projects: Array.isArray(c.projects)
        ? c.projects
            .map((p: any) => ({ key: str(p?.key, '').trim().toUpperCase(), folder: str(p?.folder, '').trim(), prompt: str(p?.prompt, ''), prPrompt: str(p?.prPrompt, '') }))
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
