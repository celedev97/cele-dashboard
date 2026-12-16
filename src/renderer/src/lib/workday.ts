import type { TogglEntry } from '@shared/types'

/** Giornata da togglare: targetSeconds nella finestra startHour-endHour (default 6 ore tra le 8 e le 14). */
export interface WorkdayCfg {
  startHour: number
  endHour: number
  targetSeconds: number
}
export const DEFAULT_WORKDAY: WorkdayCfg = { startHour: 8, endHour: 14, targetSeconds: 6 * 3600 }

/** Legge i valori (testo libero, anche con la virgola) dalla config della card; valori non validi = default. */
export function parseWorkday(startRaw?: unknown, endRaw?: unknown, targetRaw?: unknown): WorkdayCfg {
  const num = (v: unknown): number => (typeof v === 'string' || typeof v === 'number' ? Number(String(v).trim().replace(',', '.')) : NaN)
  const d = DEFAULT_WORKDAY
  const s = num(startRaw)
  const e = num(endRaw)
  const t = num(targetRaw)
  const startHour = Number.isInteger(s) && s >= 0 && s <= 22 ? s : d.startHour
  const endHour = Number.isInteger(e) && e > startHour && e <= 24 ? e : startHour < d.endHour ? d.endHour : Math.min(24, startHour + 1)
  const targetSeconds = Number.isFinite(t) && t > 0 && t <= 24 ? Math.round(t * 3600) : d.targetSeconds
  return { startHour, endHour, targetSeconds }
}
const MIN_GAP_MS = 5 * 60_000

export interface WorkdayStatus {
  expectedSeconds: number
  behindSeconds: number
  remainingSeconds: number
  finished: boolean
}

export function windowBounds(now: Date, wd: WorkdayCfg = DEFAULT_WORKDAY): { start: number; end: number } {
  const s = new Date(now)
  s.setHours(wd.startHour, 0, 0, 0)
  const e = new Date(now)
  e.setHours(wd.endHour, 0, 0, 0)
  return { start: s.getTime(), end: e.getTime() }
}

/**
 * Copertura della giornata: i secondi realmente coperti nella finestra di lavoro, con le sovrapposizioni
 * contate una volta sola (due entry nello stesso orario non valgono il doppio).
 */
export interface Coverage {
  /** secondi coperti nella finestra 8-14, sovrapposizioni unite */
  coveredSeconds: number
  /** come sopra ma solo fino ad adesso (per il ritardo: l'entry futura non conta ancora) */
  coveredUntilNowSeconds: number
  /** secondi "in piu'" dovuti a entry sovrapposte dentro la finestra */
  overlapSeconds: number
  /** secondi togglati fuori dalla finestra 8-14 (non contano per il target) */
  outsideSeconds: number
}

function unionMs(intervals: [number, number][]): number {
  const sorted = intervals.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])
  let total = 0
  let curS = -Infinity
  let curE = -Infinity
  for (const [s, e] of sorted) {
    if (s > curE) {
      if (curE > curS) total += curE - curS
      curS = s
      curE = e
    } else curE = Math.max(curE, e)
  }
  if (curE > curS) total += curE - curS
  return total
}

export function coverage(entries: TogglEntry[], now: Date, wd: WorkdayCfg = DEFAULT_WORKDAY): Coverage {
  const { start, end } = windowBounds(now, wd)
  const nowMs = now.getTime()
  const all: [number, number][] = entries.map((e) => [e.startMs, e.stopMs ?? nowMs])
  const inside = all.map(([s, e]) => [Math.max(s, start), Math.min(e, end)] as [number, number]).filter(([s, e]) => e > s)
  const untilNow = inside.map(([s, e]) => [s, Math.min(e, nowMs)] as [number, number])
  const covered = unionMs(inside)
  const sumInside = inside.reduce((t, [s, e]) => t + (e - s), 0)
  const sumAll = all.reduce((t, [s, e]) => t + Math.max(0, e - s), 0)
  return {
    coveredSeconds: covered / 1000,
    coveredUntilNowSeconds: unionMs(untilNow) / 1000,
    overlapSeconds: (sumInside - covered) / 1000,
    outsideSeconds: (sumAll - sumInside) / 1000
  }
}

export function workdayStatus(cov: Coverage, now: Date, wd: WorkdayCfg = DEFAULT_WORKDAY): WorkdayStatus {
  const { start, end } = windowBounds(now, wd)
  const windowMs = end - start
  const elapsed = Math.min(Math.max(now.getTime() - start, 0), windowMs)
  const expectedSeconds = (elapsed / windowMs) * wd.targetSeconds
  return {
    expectedSeconds,
    behindSeconds: Math.max(0, expectedSeconds - cov.coveredUntilNowSeconds),
    remainingSeconds: Math.max(0, wd.targetSeconds - cov.coveredSeconds),
    finished: cov.coveredSeconds >= wd.targetSeconds
  }
}

export interface Block {
  entry: TogglEntry
  /** frazione 0..1 della finestra */
  from: number
  to: number
}

/**
 * Intervallo mostrato dalla timeline: la finestra 8-14, allargata a ore intere se ci sono entry fuori
 * (cosi' una entry messa prima delle 8 o dopo le 14 resta visibile e si puo' spostare). Mai oltre la giornata.
 */
export function viewBounds(entries: TogglEntry[], now: Date, wd: WorkdayCfg = DEFAULT_WORKDAY): { start: number; end: number } {
  const w = windowBounds(now, wd)
  const day0 = new Date(now)
  day0.setHours(0, 0, 0, 0)
  const H = 3600_000
  let start = w.start
  let end = w.end
  for (const e of entries) {
    start = Math.min(start, Math.floor((e.startMs - day0.getTime()) / H) * H + day0.getTime())
    end = Math.max(end, Math.ceil(((e.stopMs ?? now.getTime()) - day0.getTime()) / H) * H + day0.getTime())
  }
  return { start: Math.max(start, day0.getTime()), end: Math.min(end, day0.getTime() + 24 * H) }
}

/** Entry ritagliate sull'intervallo mostrato (di default la finestra di lavoro). */
export function blocks(entries: TogglEntry[], now: Date, bounds: { start: number; end: number } = windowBounds(now)): Block[] {
  const { start, end } = bounds
  const w = end - start
  const out: Block[] = []
  for (const entry of entries) {
    const a = Math.max(entry.startMs, start)
    const b = Math.min(entry.stopMs ?? now.getTime(), end)
    if (b > a) out.push({ entry, from: (a - start) / w, to: (b - start) / w })
  }
  return out.sort((x, y) => x.from - y.from)
}

/** Buchi non togglati tra l'inizio finestra e adesso (almeno 5 minuti). */
export function gaps(entries: TogglEntry[], now: Date, wd: WorkdayCfg = DEFAULT_WORKDAY): { from: number; to: number; minutes: number }[] {
  const { start, end } = windowBounds(now, wd)
  const w = end - start
  const limit = Math.min(now.getTime(), end)
  const covered = blocks(entries, now, { start, end })
    .map((b) => [start + b.from * w, start + b.to * w] as [number, number])
    .sort((a, b) => a[0] - b[0])
  const out: { from: number; to: number; minutes: number }[] = []
  let cursor = start
  const push = (a: number, b: number): void => {
    if (b - a >= MIN_GAP_MS) out.push({ from: (a - start) / w, to: (b - start) / w, minutes: Math.round((b - a) / 60000) })
  }
  for (const [a, b] of covered) {
    if (a > cursor) push(cursor, Math.min(a, limit))
    cursor = Math.max(cursor, b)
  }
  if (limit > cursor) push(cursor, limit)
  return out
}

export const entrySeconds = (e: TogglEntry, now: Date): number => (e.running ? Math.max(0, (now.getTime() - e.startMs) / 1000) : e.seconds)

/** Somma dei secondi per chiave (ordinata decrescente); chiave null = ignorata. */
export function groupSeconds(entries: TogglEntry[], now: Date, keyOf: (e: TogglEntry) => string | null): { key: string; seconds: number }[] {
  const m = new Map<string, number>()
  for (const e of entries) {
    const k = keyOf(e)
    if (k == null) continue
    m.set(k, (m.get(k) ?? 0) + entrySeconds(e, now))
  }
  return [...m].map(([key, seconds]) => ({ key, seconds })).sort((a, b) => b.seconds - a.seconds)
}

/** Affianca i blocchi sovrapposti: assegna a ognuno una colonna e il numero di colonne del suo gruppo. */
export function layoutColumns(items: { from: number; to: number; entry: TogglEntry }[]): Map<number, { col: number; cols: number }> {
  const sorted = [...items].sort((a, b) => a.from - b.from || a.to - b.to)
  const result = new Map<number, { col: number; cols: number }>()
  let cluster: number[] = []
  let colEnds: number[] = []
  let clusterEnd = -Infinity
  const flush = (): void => {
    for (const id of cluster) result.get(id)!.cols = colEnds.length
    cluster = []
    colEnds = []
  }
  for (const b of sorted) {
    if (b.from >= clusterEnd - 1e-9) flush()
    let col = colEnds.findIndex((end) => end <= b.from + 1e-9)
    if (col === -1) col = colEnds.length
    colEnds[col] = b.to
    clusterEnd = cluster.length ? Math.max(clusterEnd, b.to) : b.to
    cluster.push(b.entry.id)
    result.set(b.entry.id, { col, cols: 1 })
  }
  flush()
  return result
}
