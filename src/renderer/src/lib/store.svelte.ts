import { createSection } from './section.svelte'

// Sezioni condivise: i pannelli le leggono, la barra in alto le aggiorna tutte.
export const jira = createSection(() => window.api.jira())
export const toggl = createSection(() => window.api.toggl())
export const prs = createSection(() => window.api.prs())

// Progetti e tag Toggl: caricati una volta, ricaricati solo col refresh manuale di Toggl (rate limit).
let forceMeta = false
export const togglMeta = createSection(() => {
  const f = forceMeta
  forceMeta = false
  return window.api.togglMeta(f)
})
export const refreshTogglAll = (): Promise<unknown> => {
  forceMeta = true
  return Promise.all([toggl.refresh(), togglMeta.refresh()])
}

export const refreshAll = (): Promise<unknown> => Promise.all([jira.refresh(), toggl.refresh(), prs.refresh(), togglMeta.refresh()])
export const anyLoading = (): boolean => jira.loading || toggl.loading || prs.loading

const FOCUS_MIN_INTERVAL_MS = 2 * 60_000

/** Al focus della finestra rinfresca Jira e GitHub se l'ultimo fetch ha almeno 2 minuti. Toggl escluso (rate limit). */
export function refreshOnFocus(): () => void {
  const onFocus = (): void => {
    for (const s of [jira, prs]) {
      if (!s.loading && Date.now() - s.updatedAt >= FOCUS_MIN_INTERVAL_MS) s.refresh()
    }
  }
  window.addEventListener('focus', onFocus)
  return () => window.removeEventListener('focus', onFocus)
}
