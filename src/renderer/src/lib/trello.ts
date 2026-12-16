import type { TrelloBoard, TrelloCard } from '@shared/types'

export interface TrelloFilters {
  who: string
  people: string[]
  boards: string[]
  lists: string[]
  excludeLists: string[]
  labels: string[]
  due: string
  search: string
}

const low = (a: string[]): string[] => a.map((x) => x.toLowerCase())

export function trelloFilter(cards: TrelloCard[], f: TrelloFilters, meOf: (c: TrelloCard) => string, hiddenLists: Set<string>): TrelloCard[] {
  const people = low(f.people)
  const boards = low(f.boards)
  const lists = low(f.lists)
  const exLists = low(f.excludeLists)
  const labels = low(f.labels)
  const q = f.search.trim().toLowerCase()
  const now = Date.now()
  return cards.filter((c) => {
    const ms = c.members.map((m) => m.toLowerCase())
    // "me" e' l'utente dell'account da cui arriva la card
    const me = meOf(c).toLowerCase()
    if (f.who === 'me' && !ms.includes(me)) return false
    if (f.who === 'unassigned' && ms.length) return false
    if (f.who === 'people' && people.length && !people.map((p) => (p === 'me' ? me : p)).some((p) => ms.includes(p) || c.memberNames.some((n) => n.toLowerCase().includes(p)))) return false
    if (boards.length && !boards.includes(c.board.toLowerCase()) && !boards.includes(c.boardId)) return false
    const l = c.list.toLowerCase()
    if (lists.length && !lists.includes(l)) return false
    if (exLists.includes(l) || hiddenLists.has(`${c.boardId}|${l}`)) return false
    if (labels.length && !c.labels.some((x) => labels.includes(x.name.toLowerCase()) || labels.includes(x.color.toLowerCase()))) return false
    const due = c.due ? Date.parse(c.due) : null
    if (f.due === 'overdue' && !(due !== null && due < now && !c.dueComplete)) return false
    if (f.due === 'week' && !(due !== null && due < now + 7 * 86_400_000 && !c.dueComplete)) return false
    if (f.due === 'has' && due === null) return false
    if (f.due === 'none' && due !== null) return false
    return !q || c.name.toLowerCase().includes(q)
  })
}

export interface TrelloGroup {
  key: string
  title: string
  boardId: string
  /** solo raggruppando per lista: dove si sposta una card rilasciata nella colonna */
  listId: string | null
  cards: TrelloCard[]
}

/**
 * `pos` Trello per rilasciare la card `moving` sopra/sotto `target` (senza target: in fondo).
 * `all` sono tutte le card, non solo quelle visibili: i vicini vanno cercati nella lista completa.
 */
export function trelloDropPos(all: TrelloCard[], listId: string, moving: string, target: string | null, after: boolean): number {
  const list = all.filter((c) => c.listId === listId && c.id !== moving).sort((a, b) => a.pos - b.pos)
  const t = list.findIndex((c) => c.id === target)
  const i = t < 0 ? list.length : t + (after ? 1 : 0)
  const prev = list[i - 1]?.pos ?? 0
  const next = list[i]?.pos
  return next === undefined ? prev + 65536 : (prev + next) / 2
}

/** Raggruppando per lista l'ordine e' quello di Trello; altrimenti prima chi scade prima, poi le card senza scadenza. */
export function trelloGroups(cards: TrelloCard[], by: string, empty: TrelloBoard | null, keepList: (name: string) => boolean): TrelloGroup[] {
  const byDue = (a: TrelloCard, b: TrelloCard): number => (a.due ? Date.parse(a.due) : Infinity) - (b.due ? Date.parse(b.due) : Infinity) || a.name.localeCompare(b.name)
  if (by === 'none') return [{ key: 'all', title: '', boardId: '', listId: null, cards: [...cards].sort(byDue) }]
  const multi = new Set(cards.map((c) => c.boardId)).size > 1
  const map = new Map<string, TrelloGroup & { pos: number; board: string }>()
  for (const c of cards) {
    const key = by === 'board' ? c.boardId : c.listId
    const title = by === 'board' ? c.board : multi ? `${c.list} · ${c.board}` : c.list
    const g = map.get(key) ?? { key, title, boardId: c.boardId, listId: by === 'board' ? null : c.listId, cards: [], pos: c.listPos, board: c.board }
    g.cards.push(c)
    map.set(key, g)
  }
  // una board sola scelta: si vedono anche le sue liste vuote, per poterci rilasciare le card
  if (by === 'list' && empty) {
    for (const l of empty.lists) if (!map.has(l.id) && keepList(l.name)) map.set(l.id, { key: l.id, title: l.name, boardId: empty.id, listId: l.id, cards: [], pos: l.pos, board: empty.name })
  }
  return [...map.values()]
    .sort((a, b) => (by === 'board' ? a.title.localeCompare(b.title) : a.board.localeCompare(b.board) || a.pos - b.pos))
    .map((g) => ({ key: g.key, title: g.title, boardId: g.boardId, listId: g.listId, cards: g.cards.sort(by === 'list' ? (a, b) => a.pos - b.pos : byDue) }))
}
