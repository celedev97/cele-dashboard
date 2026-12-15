import type { JiraIssue, JiraView, Settings } from '@shared/types'

let settings = $state<Settings | null>(null)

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

/** Impostazioni condivise + elenco delle viste Jira (preset di filtri). La vista scelta e' per card: vedi JiraPanel. */
export const views = {
  get settings() { return settings },
  get list(): JiraView[] { return settings?.jiraViews ?? [] },
  set(s: Settings): void { settings = s },
  async load(): Promise<void> { settings = await window.api.getSettings() }
}
