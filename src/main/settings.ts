import { app } from 'electron'
import { join } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { CardInstance, DashboardDef, JiraView, LayoutSegment, Settings } from '../shared/types'
import { DEFAULT_CARDS, DEFAULT_LAYOUT, MODULES, cardType } from '../shared/modules'

/** Card valide: tipo noto (dichiarato da un modulo), id unico, config oggetto JSON. Senza lista salvata: quelle di default. */
function sanitizeCards(raw: unknown): CardInstance[] {
  if (!Array.isArray(raw)) return structuredClone(DEFAULT_CARDS)
  const seen = new Set<string>()
  const out: CardInstance[] = []
  for (const c of raw as any[]) {
    const id = typeof c?.id === 'string' ? c.id.trim() : ''
    if (!/^[A-Za-z0-9._-]{1,48}$/.test(id) || seen.has(id) || typeof c?.type !== 'string' || !cardType(c.type)) continue
    let config: Record<string, unknown> = {}
    try {
      const j = JSON.parse(JSON.stringify(c.config ?? {}))
      if (j && typeof j === 'object' && !Array.isArray(j)) config = j
    } catch {
      // config non serializzabile: riparte vuota
    }
    seen.add(id)
    out.push({ id, type: c.type, config })
  }
  return out
}

/** Ogni card compare una sola volta in tutte le dashboard (`used` e' condiviso); quelle ignote sono scartate. */
function sanitizeLayout(raw: unknown, cards: CardInstance[], used: Set<string>): LayoutSegment[] {
  const ids = cards.map((c) => c.id)
  if (!Array.isArray(raw)) raw = []
  const take = (v: unknown): string | null => (typeof v === 'string' && ids.includes(v) && !used.has(v) ? (used.add(v), v) : null)
  const out: LayoutSegment[] = []
  for (const s of raw as any[]) {
    if (s && typeof s === 'object' && 'full' in s) {
      const id = take(s.full)
      if (id) out.push({ full: id })
    } else if (Array.isArray(s?.cols) && s.cols.length >= 1 && s.cols.length <= 12) {
      const c = s.cols.map((col: unknown) => (Array.isArray(col) ? col.map(take).filter((x): x is string => x !== null) : [])).filter((col: string[]) => col.length)
      if (c.length) out.push({ cols: c })
    }
  }
  return out
}

const icon = (v: unknown): string => (typeof v === 'string' ? Array.from(v.trim()).slice(0, 2).join('') : '')

/** Almeno una dashboard. Vecchie impostazioni (layout unico): diventa la dashboard "Dashboard". Le card orfane finiscono nella prima. */
function sanitizeDashboards(raw: unknown, legacyLayout: unknown, cards: CardInstance[]): DashboardDef[] {
  const used = new Set<string>()
  const seen = new Set<string>()
  const out: DashboardDef[] = []
  const list = Array.isArray(raw) ? raw : [{ id: 'main', name: 'Dashboard', icon: '▦', layout: legacyLayout ?? DEFAULT_LAYOUT }]
  list.forEach((d: any, i: number) => {
    let id = typeof d?.id === 'string' && /^[A-Za-z0-9._-]{1,48}$/.test(d.id) ? d.id : `dashboard-${i}`
    while (seen.has(id)) id += '-'
    seen.add(id)
    const name = typeof d?.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 40) : `Dashboard ${i + 1}`
    out.push({ id, name, icon: icon(d?.icon), layout: sanitizeLayout(d?.layout, cards, used) })
  })
  if (!out.length) out.push({ id: 'main', name: 'Dashboard', icon: '▦', layout: sanitizeLayout(DEFAULT_LAYOUT, cards, used) })
  const missing = cards.map((c) => c.id).filter((id) => !used.has(id))
  if (missing.length) out[0].layout.push({ cols: [missing, []] })
  return out
}

export const DEFAULT_SETTINGS: Settings = {
  modules: Object.fromEntries(MODULES.map((m) => [m.id, true])),
  cards: DEFAULT_CARDS,
  updates: { auto: true, ignored: '' },
  dashboards: [{ id: 'main', name: 'Dashboard', icon: '▦', layout: DEFAULT_LAYOUT }],
  toggl: { projectByJiraKey: {}, defaultMinutes: 30 },
  jiraViews: [
    { id: 'da-fare', icon: '📋', name: 'Da fare', mode: 'exclude', statuses: ['Developed', 'Merge request'], changedThisWeek: false, projects: [] },
    { id: 'fatto', icon: '✅', name: 'Fatto (settimana)', mode: 'include', statuses: ['Verified'], changedThisWeek: true, projects: [] },
    { id: 'tutto', icon: '🗂', name: 'Tutto', mode: 'exclude', statuses: [], changedThisWeek: false, projects: [] }
  ],
  claude: {
    trelloPrompt: 'Card Trello "{title}" ({board} > {list}): {url}\n\n{desc}\n\n{checklist}',
    trelloRules: [],
    defaultFolder: '',
    defaultPrompt: '{url}',
    defaultPrPrompt: '{url}',
    multiPrompt: 'Lavora su queste {count} storie:\n{stories}',
    multiLine: '- {key}: {summary} ({url})',
    multiFolder: '',
    trelloMultiPrompt: 'Lavora su queste {count} card Trello:\n{cards}',
    trelloMultiLine: '- {title} ({board} > {list}): {url}',
    trelloMultiFolder: '',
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
  const cards = sanitizeCards(raw?.cards)
  // vecchie impostazioni (senza lista card): la timeline Toggl era fissa in cima, ora e' una card a tutta larghezza
  const rawLayout = raw?.cards === undefined && Array.isArray(raw?.layout) ? [{ full: 'toggl' }, ...raw.layout] : raw?.layout
  return {
    modules: Object.fromEntries(MODULES.map((m) => [m.id, raw?.modules?.[m.id] !== false])),
    cards,
    updates: { auto: raw?.updates?.auto !== false, ignored: str(raw?.updates?.ignored, '').trim().slice(0, 40) },
    dashboards: sanitizeDashboards(raw?.dashboards, rawLayout, cards),
    toggl: { projectByJiraKey: map, defaultMinutes: Number.isInteger(dm) && dm >= 5 && dm <= 480 ? dm : 30 },
    jiraViews: sanitizeViews(raw?.jiraViews),
    claude: {
      trelloPrompt: str(c.trelloPrompt, DEFAULT_SETTINGS.claude.trelloPrompt),
      trelloRules: Array.isArray(c.trelloRules)
        ? c.trelloRules.map((r: any) => ({ board: str(r?.board, '').trim(), folder: str(r?.folder, '').trim(), prompt: str(r?.prompt, '') })).filter((r: { board: string }) => r.board)
        : [],
      defaultFolder: str(c.defaultFolder, ''),
      defaultPrompt: str(c.defaultPrompt, DEFAULT_SETTINGS.claude.defaultPrompt),
      defaultPrPrompt: str(c.defaultPrPrompt, DEFAULT_SETTINGS.claude.defaultPrPrompt),
      multiPrompt: str(c.multiPrompt, DEFAULT_SETTINGS.claude.multiPrompt),
      multiLine: str(c.multiLine, DEFAULT_SETTINGS.claude.multiLine),
      multiFolder: str(c.multiFolder, ''),
      trelloMultiPrompt: str(c.trelloMultiPrompt, DEFAULT_SETTINGS.claude.trelloMultiPrompt),
      trelloMultiLine: str(c.trelloMultiLine, DEFAULT_SETTINGS.claude.trelloMultiLine),
      trelloMultiFolder: str(c.trelloMultiFolder, ''),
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
