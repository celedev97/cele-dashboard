import type { JiraIssue, JiraView, Settings } from '@shared/types'

const KEY = 'jira.activeView'

let settings = $state<Settings | null>(null)
let activeId = $state(localStorage.getItem(KEY) ?? '')
let override = $state<string[] | null>(null) // stati nascosti scelti con i chip, non salvati nella vista

const lower = (xs: string[]): Set<string> => new Set(xs.map((x) => x.toLowerCase()))

/**
 * Issue candidate per una vista, prima del filtro per stato: progetti, "cambio di stato questa settimana"
 * e, per le viste che nascondono stati, niente issue gia' completate (sono nei dati solo per le viste "fatto").
 */
export function baseIssues(issues: JiraIssue[], view: JiraView): JiraIssue[] {
  const projects = new Set(view.projects)
  return issues.filter(
    (i) =>
      (projects.size === 0 || projects.has(i.project)) &&
      (!view.changedThisWeek || i.statusChangedThisWeek) &&
      (view.mode === 'include' || i.statusCategory !== 'done')
  )
}

/** Stati nascosti (minuscolo) definiti dalla vista. In modalita' include: gli stati presenti non elencati (lista vuota: solo i completati). */
export function hiddenFor(view: JiraView, issues: JiraIssue[]): Set<string> {
  const set = lower(view.statuses)
  if (view.mode === 'exclude') return set
  const base = baseIssues(issues, view)
  if (set.size === 0) return new Set(base.filter((i) => i.statusCategory === 'done').map((i) => i.status.toLowerCase()))
  return new Set(base.map((i) => i.status.toLowerCase()).filter((s) => !set.has(s)))
}

export function filterByView(issues: JiraIssue[], view: JiraView, hidden: Set<string> = hiddenFor(view, issues)): JiraIssue[] {
  return baseIssues(issues, view).filter((i) => !hidden.has(i.status.toLowerCase()))
}

export const views = {
  get settings() { return settings },
  get list(): JiraView[] { return settings?.jiraViews ?? [] },
  get active(): JiraView | null {
    const l = settings?.jiraViews ?? []
    return l.find((v) => v.id === activeId) ?? l[0] ?? null
  },
  /** stati nascosti correnti: override dei chip oppure quelli della vista */
  hidden(issues: JiraIssue[]): Set<string> {
    if (override) return lower(override)
    const v = this.active
    return v ? hiddenFor(v, issues) : new Set()
  },
  get overridden(): boolean { return override !== null },
  set(s: Settings): void { settings = s; override = null },
  async load(): Promise<void> { settings = await window.api.getSettings() },
  select(id: string): void {
    activeId = id
    override = null
    localStorage.setItem(KEY, id)
  },
  toggleStatus(status: string, issues: JiraIssue[]): void {
    const set = this.hidden(issues)
    const k = status.toLowerCase()
    if (set.has(k)) set.delete(k)
    else set.add(k)
    override = [...set]
  },
  resetOverride(): void { override = null }
}
