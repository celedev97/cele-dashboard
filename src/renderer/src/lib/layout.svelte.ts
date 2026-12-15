import type { CardId, LayoutSegment } from '@shared/types'
import { views } from './views.svelte'

export const DEFAULT_LAYOUT: LayoutSegment[] = [{ cols: [['jira', 'prReview'], ['prMine']] }]

export type Dest =
  | { kind: 'before' | 'after'; target: CardId } // accanto a una card (stessa colonna, o a tutta larghezza se il bersaglio lo e')
  | { kind: 'colEnd'; seg: number; col: 0 | 1 } // in fondo a una colonna
  | { kind: 'gap'; index: number } // nuova riga a tutta larghezza prima del segmento `index`

type Work = { full: CardId | null } | { cols: [CardId[], CardId[]] }
const isFull = (s: Work): s is { full: CardId | null } => 'full' in s

function clone(l: LayoutSegment[]): Work[] {
  return l.map((s) => ('full' in s ? { full: s.full } : { cols: [[...s.cols[0]], [...s.cols[1]]] as [CardId[], CardId[]] }))
}
function finish(w: Work[]): LayoutSegment[] {
  return w.filter((s) => (isFull(s) ? s.full !== null : s.cols[0].length + s.cols[1].length > 0)) as LayoutSegment[]
}

export function moveCard(layout: LayoutSegment[], id: CardId, dest: Dest): LayoutSegment[] {
  const w = clone(layout)
  // riferimenti stabili alla destinazione, presi prima della rimozione
  const segRef = dest.kind === 'colEnd' ? w[dest.seg] : null
  const gapRef = dest.kind === 'gap' ? (w[dest.index] ?? null) : null
  for (const s of w) {
    if (isFull(s)) { if (s.full === id) s.full = null } else s.cols = [s.cols[0].filter((x) => x !== id), s.cols[1].filter((x) => x !== id)]
  }
  if (dest.kind === 'colEnd') {
    if (segRef && !isFull(segRef)) segRef.cols[dest.col].push(id)
    else w.push({ full: id })
  } else if (dest.kind === 'gap') {
    const at = gapRef ? w.indexOf(gapRef) : -1
    w.splice(at < 0 ? w.length : at, 0, { full: id })
  } else {
    const i = w.findIndex((s) => (isFull(s) ? s.full === dest.target : s.cols[0].includes(dest.target) || s.cols[1].includes(dest.target)))
    if (i < 0) w.push({ full: id })
    else {
      const s = w[i]
      if (isFull(s)) w.splice(dest.kind === 'before' ? i : i + 1, 0, { full: id })
      else {
        const col = s.cols[0].includes(dest.target) ? s.cols[0] : s.cols[1]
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
  const i = w.findIndex((s) => (isFull(s) ? s.full === id : s.cols[0].includes(id) || s.cols[1].includes(id)))
  if (i < 0) return layout
  const s = w[i]
  if (isFull(s)) {
    const prev = w[i - 1]
    const next = w[i + 1]
    s.full = null
    const shorter = (c: [CardId[], CardId[]]): 0 | 1 => (c[1].length < c[0].length ? 1 : 0)
    if (prev && !isFull(prev)) prev.cols[shorter(prev.cols)].push(id)
    else if (next && !isFull(next)) next.cols[shorter(next.cols)].unshift(id)
    else w[i] = { cols: [[id], []] }
  } else {
    s.cols = [s.cols[0].filter((x) => x !== id), s.cols[1].filter((x) => x !== id)]
    w.splice(i + 1, 0, { full: id })
  }
  return finish(w)
}

let editing = $state(false)

export const layout = {
  get editing() { return editing },
  set editing(v: boolean) { editing = v },
  get segments(): LayoutSegment[] { return views.settings?.layout?.length ? views.settings.layout : DEFAULT_LAYOUT },
  /** applica subito (ottimistico) e salva nelle impostazioni */
  async apply(next: LayoutSegment[]): Promise<void> {
    const s = views.settings
    if (!s) return
    s.layout = next
    const res = await window.api.saveSettings($state.snapshot(s))
    if (!res.ok) console.error('Layout non salvato:', res.error)
  },
  move(id: CardId, dest: Dest): void { void this.apply(moveCard(this.segments, id, dest)) },
  toggle(id: CardId): void { void this.apply(toggleWide(this.segments, id)) },
  reset(): void { void this.apply(structuredClone(DEFAULT_LAYOUT)) }
}
