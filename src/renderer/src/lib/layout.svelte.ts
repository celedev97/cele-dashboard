import type { CardId, CardInstance, DashboardDef, LayoutSegment } from '@shared/types'
import { DEFAULT_CARDS, DEFAULT_LAYOUT, cardType } from '@shared/modules'
import { views } from './views.svelte'

export { DEFAULT_LAYOUT }

export type Dest =
  | { kind: 'before' | 'after'; target: CardId } // sopra/sotto una card, nella sua colonna (o riga a tutta larghezza)
  | { kind: 'left' | 'right'; target: CardId } // nuova colonna a sinistra/destra della colonna della card
  | { kind: 'colEnd'; seg: number; col: number } // in fondo a una colonna
  | { kind: 'gap'; index: number } // nuova riga a tutta larghezza prima del segmento `index`

type Work = { full: CardId | null } | { cols: CardId[][] }
const isFull = (s: Work): s is { full: CardId | null } => 'full' in s

function clone(l: LayoutSegment[]): Work[] {
  return l.map((s) => ('full' in s ? { full: s.full } : { cols: s.cols.map((c) => [...c]) }))
}
/** Toglie colonne e righe vuote; una riga con una sola card diventa a tutta larghezza. */
function finish(w: Work[]): LayoutSegment[] {
  const out: LayoutSegment[] = []
  for (const s of w) {
    if (isFull(s)) {
      if (s.full !== null) out.push({ full: s.full })
      continue
    }
    const cols = s.cols.filter((c) => c.length)
    if (!cols.length) continue
    out.push(cols.length === 1 && cols[0].length === 1 ? { full: cols[0][0] } : { cols })
  }
  return out
}
const rowOf = (w: Work[], id: CardId): number => w.findIndex((s) => (isFull(s) ? s.full === id : s.cols.some((c) => c.includes(id))))
/** Indice della colonna piu' corta (a parita', la prima). */
const shortest = (cols: CardId[][]): number => cols.reduce((best, c, i) => (c.length < cols[best].length ? i : best), 0)

export function moveCard(layout: LayoutSegment[], id: CardId, dest: Dest): LayoutSegment[] {
  const w = clone(layout)
  // riferimenti stabili alla destinazione, presi prima della rimozione
  const segRef = dest.kind === 'colEnd' ? w[dest.seg] : null
  const gapRef = dest.kind === 'gap' ? (w[dest.index] ?? null) : null
  for (const s of w) {
    if (isFull(s)) { if (s.full === id) s.full = null } else s.cols = s.cols.map((c) => c.filter((x) => x !== id))
  }
  if (dest.kind === 'colEnd') {
    if (segRef && !isFull(segRef) && segRef.cols[dest.col]) segRef.cols[dest.col].push(id)
    else w.push({ full: id })
  } else if (dest.kind === 'gap') {
    const at = gapRef ? w.indexOf(gapRef) : -1
    w.splice(at < 0 ? w.length : at, 0, { full: id })
  } else {
    const i = rowOf(w, dest.target)
    if (i < 0) w.push({ full: id })
    else {
      const s = w[i]
      if (dest.kind === 'left' || dest.kind === 'right') {
        // nuova colonna accanto a quella del bersaglio (una riga a tutta larghezza diventa due colonne)
        if (isFull(s)) w[i] = { cols: dest.kind === 'left' ? [[id], [dest.target]] : [[dest.target], [id]] }
        else {
          const ci = s.cols.findIndex((c) => c.includes(dest.target))
          s.cols.splice(dest.kind === 'left' ? ci : ci + 1, 0, [id])
        }
      } else if (isFull(s)) w.splice(dest.kind === 'before' ? i : i + 1, 0, { full: id })
      else {
        const col = s.cols.find((c) => c.includes(dest.target))!
        const j = col.indexOf(dest.target)
        col.splice(dest.kind === 'before' ? j : j + 1, 0, id)
      }
    }
  }
  return finish(w)
}

/** Alterna tra card a larghezza intera e card in colonna. */
export function toggleWide(layout: LayoutSegment[], id: CardId): LayoutSegment[] {
  const w = clone(layout)
  const i = rowOf(w, id)
  if (i < 0) return layout
  const s = w[i]
  if (isFull(s)) {
    const prev = w[i - 1]
    const next = w[i + 1]
    s.full = null
    if (prev && !isFull(prev)) prev.cols[shortest(prev.cols)].push(id)
    else if (next && !isFull(next)) next.cols[shortest(next.cols)].unshift(id)
    else w[i] = { cols: [[id]] }
  } else {
    s.cols = s.cols.map((c) => c.filter((x) => x !== id))
    w.splice(i + 1, 0, { full: id })
  }
  return finish(w)
}

/** Toglie una card dal layout (le righe rimaste vuote spariscono). */
export function removeFromLayout(layout: LayoutSegment[], id: CardId): LayoutSegment[] {
  return finish(clone(layout).map((s) => (isFull(s) ? (s.full === id ? { full: null } : s) : { cols: s.cols.map((c) => c.filter((x) => x !== id)) })))
}

/** Aggiunge una card in fondo: a tutta larghezza, oppure nella colonna piu' corta dell'ultima riga a colonne. */
export function appendToLayout(layout: LayoutSegment[], id: CardId, wide: boolean): LayoutSegment[] {
  const w = clone(layout)
  const last = w[w.length - 1]
  if (!wide && last && !isFull(last)) last.cols[shortest(last.cols)].push(id)
  else w.push(wide ? { full: id } : { cols: [[id]] })
  return finish(w)
}

let editing = $state(false)
let counter = 0
let activeId = $state(localStorage.getItem('dashboard.active') ?? '')
/** null = dialogo chiuso; 'new' = nuova dashboard; altrimenti l'id della dashboard da modificare */
let dashDialog = $state<string | null>(null)

const uid = (prefix: string): string => `${prefix}-${Date.now().toString(36)}${counter++}`
const idsOf = (segs: LayoutSegment[]): CardId[] => segs.flatMap((s) => ('full' in s ? [s.full] : s.cols.flat()))

export const layout = {
  get editing() { return editing },
  set editing(v: boolean) { editing = v },
  get cards(): CardInstance[] { return views.settings?.cards ?? DEFAULT_CARDS },
  get dashboards(): DashboardDef[] { return views.settings?.dashboards ?? [] },
  /** la dashboard mostrata: quella scelta se esiste ancora, altrimenti la prima */
  get active(): DashboardDef | undefined { return this.dashboards.find((d) => d.id === activeId) ?? this.dashboards[0] },
  get dialog() { return dashDialog },
  set dialog(v: string | null) { dashDialog = v },
  get segments(): LayoutSegment[] { return this.active?.layout ?? (views.settings ? [] : DEFAULT_LAYOUT) },
  /** card della dashboard mostrata (sono le sole che scaricano dati) */
  get shownCards(): CardInstance[] {
    const ids = new Set(idsOf(this.segments))
    return this.cards.filter((c) => ids.has(c.id))
  },
  activate(id: string): void {
    activeId = id
    localStorage.setItem('dashboard.active', id)
    editing = false
  },
  /** nuova dashboard vuota, subito attiva */
  addDashboard(name: string, icon: string): void {
    const id = uid('dash')
    void this.save({ dashboards: [...this.dashboards, { id, name: name.trim() || 'Dashboard', icon, layout: [] }] })
    this.activate(id)
  },
  updateDashboard(id: string, name: string, icon: string): void {
    void this.save({ dashboards: this.dashboards.map((d) => (d.id === id ? { ...d, name: name.trim() || d.name, icon } : d)) })
  },
  /** mai l'ultima; porta con se le sue card */
  removeDashboard(id: string): void {
    if (this.dashboards.length < 2) return
    const gone = this.dashboards.find((d) => d.id === id)
    if (!gone) return
    const drop = new Set(idsOf(gone.layout))
    const rest = this.dashboards.filter((d) => d.id !== id)
    if (activeId === id) this.activate(rest[0].id)
    void this.save({ dashboards: rest, cards: this.cards.filter((c) => !drop.has(c.id)) })
  },
  moveDashboard(id: string, dir: -1 | 1): void {
    const l = [...this.dashboards]
    const i = l.findIndex((d) => d.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= l.length) return
    ;[l[i], l[j]] = [l[j], l[i]]
    void this.save({ dashboards: l })
  },
  card(id: CardId): CardInstance | undefined { return this.cards.find((c) => c.id === id) },
  /** nome mostrato: quello del tipo, con #n se ci sono piu' card dello stesso tipo */
  title(id: CardId): string {
    const c = this.card(id)
    if (!c) return id
    const same = this.cards.filter((x) => x.type === c.type)
    const n = same.indexOf(c) + 1
    return (cardType(c.type)?.name ?? c.type) + (same.length > 1 ? ` #${n}` : '')
  },
  /** applica subito (ottimistico) e salva nelle impostazioni */
  async save(patch: { layout?: LayoutSegment[]; cards?: CardInstance[]; dashboards?: DashboardDef[] }): Promise<void> {
    const s = views.settings
    if (!s) return
    if (patch.dashboards) s.dashboards = patch.dashboards
    if (patch.layout) {
      const a = this.active
      if (a) s.dashboards = s.dashboards.map((d) => (d.id === a.id ? { ...d, layout: patch.layout! } : d))
    }
    if (patch.cards) s.cards = patch.cards
    const res = await window.api.saveSettings($state.snapshot(s))
    if (!res.ok) console.error('Dashboard non salvata:', res.error)
  },
  apply(next: LayoutSegment[]): Promise<void> { return this.save({ layout: next }) },
  move(id: CardId, dest: Dest): void { void this.apply(moveCard(this.segments, id, dest)) },
  toggle(id: CardId): void { void this.apply(toggleWide(this.segments, id)) },
  add(type: string): void {
    const t = cardType(type)
    if (!t) return
    const id = `${type.replace(/[^a-z0-9]/gi, '-')}-${Date.now().toString(36)}${counter++}`
    void this.save({ cards: [...this.cards, { id, type, config: {} }], layout: appendToLayout(this.segments, id, !!t.wide) })
  },
  remove(id: CardId): void {
    void this.save({ cards: this.cards.filter((c) => c.id !== id), layout: removeFromLayout(this.segments, id) })
  },
  /** config di una card (es. la vista Jira scelta), salvata nelle impostazioni */
  config<T = unknown>(id: CardId, key: string): T | undefined { return this.card(id)?.config[key] as T | undefined },
  setConfig(id: CardId, key: string, value: unknown): void { this.setConfigs(id, { [key]: value }) },
  setConfigs(id: CardId, patch: Record<string, unknown>): void {
    void this.save({ cards: this.cards.map((c) => (c.id === id ? { ...c, config: { ...c.config, ...patch } } : c)) })
  },
  /** titolo personalizzato della card, altrimenti quello standard */
  heading(id: CardId, fallback: string): string {
    const t = this.config<string>(id, 'title')
    return typeof t === 'string' && t.trim() ? t.trim() : fallback
  },
  list(id: CardId, key: string): string[] {
    const v = this.config<unknown>(id, key)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  },
  /** riporta la dashboard mostrata alle card di default (le sue card attuali sono tolte; le altre dashboard non cambiano) */
  reset(): void {
    const drop = new Set(idsOf(this.segments))
    const keep = this.cards.filter((c) => !drop.has(c.id))
    const taken = new Set(keep.map((c) => c.id))
    const map = new Map(DEFAULT_CARDS.map((c) => [c.id, taken.has(c.id) ? uid(c.id) : c.id]))
    const cards = [...keep, ...DEFAULT_CARDS.map((c) => ({ id: map.get(c.id)!, type: c.type, config: structuredClone(c.config) }))]
    const next: LayoutSegment[] = DEFAULT_LAYOUT.map((s) => ('full' in s ? { full: map.get(s.full)! } : { cols: s.cols.map((c) => c.map((x) => map.get(x)!)) }))
    void this.save({ cards, layout: next })
  }
}
