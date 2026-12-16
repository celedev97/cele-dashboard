import { untrack } from 'svelte'
import type { JiraIssue, PullRequests, Section, TogglMeta, TogglToday, TrelloData } from '@shared/types'
import { moduleOfCard } from '@shared/modules'
import { createSection } from './section.svelte'
import { moduleNeeded } from './modules.svelte'
import { layout } from './layout.svelte'
import { accounts, cardAccounts } from './accounts.svelte'

type Sec<T> = ReturnType<typeof createSection<T>>

// Una sezione per (tipo di dato, account): i pannelli le leggono, la barra in alto le aggiorna tutte.
const cache = new Map<string, Sec<any>>()
function sec<T>(kind: string, account: string, fetcher: (a: string) => Promise<Section<T>>): Sec<T> {
  const k = `${kind}:${account}`
  let s = cache.get(k)
  if (!s) cache.set(k, (s = createSection(() => fetcher(account))))
  return s
}

// Progetti e tag Toggl: caricati una volta, ricaricati solo col refresh manuale di Toggl (rate limit).
const forceMeta = new Set<string>()
const fetchMeta = (a: string): Promise<Section<TogglMeta>> => {
  const f = forceMeta.delete(a)
  return window.api.togglMeta(a, f)
}

const jiraSec = (a: string): Sec<JiraIssue[]> => sec('jira', a, (x) => window.api.jira(x))
const prsSec = (a: string): Sec<PullRequests> => sec('github', a, (x) => window.api.prs(x))
const forgejoSec = (a: string): Sec<PullRequests> => sec('forgejo', a, (x) => window.api.forgejoPrs(x))
const trelloSec = (a: string): Sec<TrelloData> => sec('trello', a, (x) => window.api.trello(x))
const togglSec = (a: string): Sec<TogglToday> => sec('toggl', a, (x) => window.api.toggl(x))
const metaSec = (a: string): Sec<TogglMeta> => sec('togglMeta', a, fetchMeta)

/** Vista unica su piu' sezioni (una per account): dati uniti, primo errore, caricamento se una carica. */
export interface View<T> {
  readonly data: T | null
  readonly error: string | null
  readonly loading: boolean
  readonly updatedAt: number
  refresh: () => Promise<void>
  /** modifica locale dopo una scrittura riuscita: applicata a ogni account (gli id coincidono con una sola card) */
  update: (fn: (d: T) => T) => void
}
function view<T>(secs: Sec<T>[], merge: (parts: T[]) => T): View<T> {
  return {
    get data() {
      const parts = secs.map((s) => s.data).filter((d): d is T => d !== null)
      return parts.length ? merge(parts) : null
    },
    get error() { return secs.map((s) => s.error).find(Boolean) ?? null },
    get loading() { return secs.some((s) => s.loading) },
    get updatedAt() { return secs.length ? Math.min(...secs.map((s) => s.updatedAt)) : 0 },
    refresh: async () => { await Promise.all(secs.map((s) => s.refresh())) },
    update: (fn) => secs.forEach((s) => s.update(fn))
  }
}

const first = <T>(parts: T[]): T => parts[0]
const dedupe = <T>(items: T[], key: (i: T) => string): T[] => {
  const seen = new Set<string>()
  return items.filter((i) => (seen.has(key(i)) ? false : (seen.add(key(i)), true)))
}
const mergePrs = (parts: PullRequests[]): PullRequests => ({
  mergedToday: parts.reduce((n, p) => n + p.mergedToday, 0),
  mine: dedupe(parts.flatMap((p) => p.mine), (p) => p.url),
  reviewRequested: dedupe(parts.flatMap((p) => p.reviewRequested), (p) => p.url)
})
const mergeTrello = (parts: TrelloData[]): TrelloData => ({
  me: parts[0].me,
  mes: Object.assign({}, ...parts.map((p) => p.mes)),
  boards: dedupe(parts.flatMap((p) => p.boards), (b) => b.id),
  cards: dedupe(parts.flatMap((p) => p.cards), (c) => c.id)
})

// viste per gli account scelti da una card
export const jiraView = (ids: string[]): View<JiraIssue[]> => view(ids.map(jiraSec), (p) => p.flat())
export const prsView = (ids: string[]): View<PullRequests> => view(ids.map(prsSec), mergePrs)
export const forgejoView = (ids: string[]): View<PullRequests> => view(ids.map(forgejoSec), mergePrs)
export const trelloView = (ids: string[]): View<TrelloData> => view(ids.map(trelloSec), mergeTrello)
/** Toggl lavora su un solo account per volta */
export const togglView = (id: string): View<TogglToday> => view([togglSec(id)], first)
export const togglMetaView = (id: string): View<TogglMeta> => view([metaSec(id)], first)

/** Account Toggl di una card: il primo spuntato (nessuno = il primo che esiste). */
export const togglAccount = (cardId: string): string => cardAccounts(cardId, 'toggl')[0] ?? 'default'

/** Ricarica Toggl (dati, progetti e tag) di un account. */
export const refreshTogglAll = (id: string): Promise<unknown> => {
  forceMeta.add(id)
  return Promise.all([togglSec(id).refresh(), metaSec(id).refresh()])
}

// viste su tutti gli account del modulo (impostazioni, elenchi di stati/progetti)
const allView = <T>(moduleId: string, make: (ids: string[]) => View<T>): View<T> => ({
  get data() { return make(accounts.ids(moduleId)).data },
  get error() { return make(accounts.ids(moduleId)).error },
  get loading() { return make(accounts.ids(moduleId)).loading },
  get updatedAt() { return make(accounts.ids(moduleId)).updatedAt },
  refresh: () => make(accounts.ids(moduleId)).refresh(),
  update: (fn) => make(accounts.ids(moduleId)).update(fn)
})
export const jira = allView('jira', jiraView)
export const prs = allView('github', prsView)
export const forgejoPrs = allView('forgejo', forgejoView)
export const trello = allView('trello', trelloView)
export const togglMeta = allView('toggl', (ids) => togglMetaView(ids[0] ?? 'default'))

interface Used { key: string; module: string; s: Sec<any> }
/** Sezioni che servono alle card presenti: per ogni card dei moduli attivi, quelle dei suoi account. */
function usedSections(): Used[] {
  const out = new Map<string, Used>()
  const add = (kind: string, module: string, account: string, s: Sec<any>): void => { out.set(`${kind}:${account}`, { key: `${kind}:${account}`, module, s }) }
  for (const c of layout.shownCards) {
    const m = moduleOfCard(c.type)?.id
    if (!m || !moduleNeeded(m)) continue
    if (m === 'toggl') {
      const a = togglAccount(c.id)
      if (accounts.loaded) { add('toggl', m, a, togglSec(a)); add('togglMeta', m, a, metaSec(a)) }
      continue
    }
    for (const a of cardAccounts(c.id, m)) {
      if (m === 'jira') add('jira', m, a, jiraSec(a))
      else if (m === 'github') add('github', m, a, prsSec(a))
      else if (m === 'forgejo') add('forgejo', m, a, forgejoSec(a))
      else if (m === 'trello') add('trello', m, a, trelloSec(a))
    }
  }
  return [...out.values()]
}

export const refreshAll = async (): Promise<unknown> => {
  await accounts.load().catch(() => undefined)
  return Promise.all(untrack(usedSections).map((u) => u.s.refresh()))
}
/** Momento (ms) dell'ultimo aggiornamento completato di TUTTE le sezioni in uso, Toggl escluso (si rinfresca da solo ogni minuto); 0 = niente ancora. */
export function lastUpdated(): number {
  const times = usedSections().filter((u) => u.module !== 'toggl').map((u) => u.s.updatedAt)
  return times.length && times.every((t) => t > 0) ? Math.min(...times) : 0
}
export const anyLoading = (): boolean => [...cache.values()].some((s) => s.loading)

/** Una card appena aggiunta (o un modulo riacceso, o un account nuovo) carica i suoi dati la prima volta. */
export function loadMissing(): void {
  for (const u of usedSections()) untrack(() => { if (!u.s.loading && u.s.updatedAt === 0) void u.s.refresh() })
}

const FOCUS_MIN_INTERVAL_MS = 2 * 60_000

/** Al focus della finestra rinfresca Jira, GitHub, Forgejo e Trello se l'ultimo fetch ha almeno 2 minuti. Toggl escluso (rate limit). */
export function refreshOnFocus(): () => void {
  const onFocus = (): void => {
    for (const u of usedSections()) {
      if (u.module !== 'toggl' && !u.s.loading && Date.now() - u.s.updatedAt >= FOCUS_MIN_INTERVAL_MS) u.s.refresh()
    }
  }
  window.addEventListener('focus', onFocus)
  return () => window.removeEventListener('focus', onFocus)
}
