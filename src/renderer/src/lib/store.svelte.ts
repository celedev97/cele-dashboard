import { untrack } from 'svelte'
import { createSection } from './section.svelte'
import { moduleNeeded } from './modules.svelte'

// Sezioni condivise: i pannelli le leggono, la barra in alto le aggiorna tutte.
export const jira = createSection(() => window.api.jira())
export const forgejoPrs = createSection(() => window.api.forgejoPrs())
export const trello = createSection(() => window.api.trello())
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

/** Sezioni dati per modulo: si scarica solo cio' che serve a una card presente di un modulo attivo. */
const sectionsOf = (): { id: string; run: Array<{ refresh: () => Promise<void> }>; watch: Array<{ loading: boolean; updatedAt: number; refresh: () => Promise<void> }> }[] => [
  { id: 'jira', run: [jira], watch: [jira] },
  { id: 'github', run: [prs], watch: [prs] },
  { id: 'forgejo', run: [forgejoPrs], watch: [forgejoPrs] },
  { id: 'trello', run: [trello], watch: [trello] },
  { id: 'toggl', run: [toggl, togglMeta], watch: [toggl, togglMeta] }
]

export const refreshAll = (): Promise<unknown> =>
  Promise.all(sectionsOf().filter((m) => moduleNeeded(m.id)).flatMap((m) => m.run.map((s) => s.refresh())))
export const anyLoading = (): boolean => jira.loading || toggl.loading || prs.loading || forgejoPrs.loading || trello.loading

/** Una card appena aggiunta (o un modulo riacceso) carica i suoi dati la prima volta. */
export function loadMissing(): void {
  for (const m of sectionsOf()) {
    if (!moduleNeeded(m.id)) continue
    untrack(() => {
      for (const s of m.watch) if (!s.loading && s.updatedAt === 0) void s.refresh()
    })
  }
}

const FOCUS_MIN_INTERVAL_MS = 2 * 60_000

/** Al focus della finestra rinfresca Jira, GitHub, Forgejo e Trello se l'ultimo fetch ha almeno 2 minuti. Toggl escluso (rate limit). */
export function refreshOnFocus(): () => void {
  const onFocus = (): void => {
    for (const s of [moduleNeeded('jira') ? jira : null, moduleNeeded('github') ? prs : null, moduleNeeded('forgejo') ? forgejoPrs : null, moduleNeeded('trello') ? trello : null]) {
      if (s && !s.loading && Date.now() - s.updatedAt >= FOCUS_MIN_INTERVAL_MS) s.refresh()
    }
  }
  window.addEventListener('focus', onFocus)
  return () => window.removeEventListener('focus', onFocus)
}
