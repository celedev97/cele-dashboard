import type { TrelloCard, TrelloCardUpdate, TrelloChecklist, TrelloChecklistOp, TrelloData } from '../../shared/types'
import { getCredential } from '../credentials'

const BASE = 'https://api.trello.com/1'
const ID = /^[0-9a-f]{24}$/

const id = (v: unknown, what: string): string => {
  if (typeof v !== 'string' || !ID.test(v)) throw new Error(`Id Trello non valido (${what})`)
  return v
}

async function call<T>(account: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, params: Record<string, string> = {}, body?: unknown): Promise<T> {
  const q = new URLSearchParams({ ...params, key: getCredential('trello', 'apiKey', account), token: getCredential('trello', 'token', account) })
  const res = await fetch(`${BASE}${path}?${q}`, {
    method,
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  if (!res.ok) throw new Error(`Trello ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return (await res.json().catch(() => null)) as T
}
const get = <T>(account: string, path: string, params: Record<string, string>): Promise<T> => call<T>(account, 'GET', path, params)

/** Tutte le card aperte delle board aperte dell'utente (una richiesta per board); i filtri sono applicati nel renderer. */
export async function fetchTrello(account: string): Promise<TrelloData> {
  const me = await get<{ username: string; fullName: string }>(account, '/members/me', { fields: 'username,fullName' })
  const boards = await get<Array<{ id: string }>>(account, '/members/me/boards', { filter: 'open', fields: 'name' })
  const full = await Promise.all(
    boards.map((b) =>
      get<any>(account, `/boards/${b.id}`, {
        fields: 'name,url',
        lists: 'open',
        list_fields: 'name,pos',
        labels: 'all',
        label_fields: 'name,color',
        cards: 'open',
        card_fields: 'name,desc,pos,idList,idMembers,labels,due,dueComplete,shortUrl,dateLastActivity,badges',
        members: 'all',
        member_fields: 'username,fullName,avatarUrl'
      })
    )
  )
  const cards: TrelloCard[] = []
  const outBoards: TrelloData['boards'] = []
  for (const b of full) {
    const lists = new Map<string, { name: string; pos: number }>((b.lists ?? []).map((l: any) => [l.id, { name: l.name, pos: Number(l.pos) || 0 }]))
    const members = new Map<string, { id: string; username: string; fullName: string }>((b.members ?? []).map((m: any) => [m.id, m]))
    outBoards.push({
      account,
      id: b.id,
      name: b.name,
      url: b.url,
      lists: (b.lists ?? []).map((l: any) => ({ id: l.id, name: l.name, pos: Number(l.pos) || 0 })).sort((x: any, y: any) => x.pos - y.pos),
      labels: (b.labels ?? []).map((l: any) => ({ id: l.id, name: l.name || '', color: l.color || '' })),
      members: (b.members ?? []).map((m: any) => ({ id: m.id, username: m.username, fullName: m.fullName, avatar: m.avatarUrl || '' }))
    })
    for (const c of b.cards ?? []) {
      const list = lists.get(c.idList)
      if (!list) continue // lista archiviata
      const ms = (c.idMembers ?? []).map((i: string) => members.get(i)).filter(Boolean) as Array<{ id: string; username: string; fullName: string }>
      cards.push({
        account,
        id: c.id,
        name: c.name,
        desc: c.desc ?? '',
        url: c.shortUrl,
        board: b.name,
        boardId: b.id,
        list: list.name,
        listId: c.idList,
        listPos: list.pos,
        pos: Number(c.pos) || 0,
        labels: (c.labels ?? []).map((l: any) => ({ id: l.id, name: l.name || '', color: l.color || '' })),
        members: ms.map((m) => m.username),
        memberNames: ms.map((m) => m.fullName),
        memberIds: ms.map((m) => m.id),
        due: c.due ?? null,
        dueComplete: c.dueComplete === true,
        updatedAt: c.dateLastActivity ?? '',
        checkTotal: Number(c.badges?.checkItems) || 0,
        checkDone: Number(c.badges?.checkItemsChecked) || 0
      })
    }
  }
  return { account, me, mes: { [account]: me }, boards: outBoards, cards }
}

export async function trelloChecklists(account: string, cardId: string): Promise<TrelloChecklist[]> {
  const raw = await get<any[]>(account, `/cards/${id(cardId, 'card')}/checklists`, { fields: 'name,pos', checkItem_fields: 'name,state,pos' })
  return raw
    .sort((a, b) => a.pos - b.pos)
    .map((c) => ({
      id: c.id,
      name: c.name,
      items: (c.checkItems ?? []).sort((a: any, b: any) => a.pos - b.pos).map((i: any) => ({ id: i.id, name: i.name, done: i.state === 'complete' }))
    }))
}

export async function updateTrelloCard(account: string, u: TrelloCardUpdate): Promise<void> {
  const body: Record<string, unknown> = {}
  if (typeof u.name === 'string') {
    if (!u.name.trim()) throw new Error('Il titolo non puo\' essere vuoto')
    body.name = u.name.trim()
  }
  if (typeof u.desc === 'string') body.desc = u.desc
  if (u.idBoard) body.idBoard = id(u.idBoard, 'board')
  if (u.idList) {
    body.idList = id(u.idList, 'lista')
    body.pos = typeof u.pos === 'number' && Number.isFinite(u.pos) && u.pos > 0 ? u.pos : 'bottom'
  }
  if (u.due !== undefined) body.due = u.due
  if (typeof u.dueComplete === 'boolean') body.dueComplete = u.dueComplete
  if (u.idLabels) body.idLabels = u.idLabels.map((x) => id(x, 'etichetta')).join(',')
  if (u.idMembers) body.idMembers = u.idMembers.map((x) => id(x, 'membro')).join(',')
  await call(account, 'PUT', `/cards/${id(u.id, 'card')}`, {}, body)
}

export async function createTrelloCard(account: string, listId: string, name: string, memberId?: string): Promise<void> {
  if (!name.trim()) throw new Error('Il titolo non puo\' essere vuoto')
  await call(account, 'POST', '/cards', {}, { idList: id(listId, 'lista'), name: name.trim(), ...(memberId ? { idMembers: id(memberId, 'membro') } : {}) })
}

export async function trelloChecklistOp(account: string, op: TrelloChecklistOp): Promise<TrelloChecklist[]> {
  const card = id(op.cardId, 'card')
  switch (op.kind) {
    case 'toggleItem':
      await call(account, 'PUT', `/cards/${card}/checkItem/${id(op.itemId, 'voce')}`, {}, { state: op.done ? 'complete' : 'incomplete' })
      break
    case 'addItem':
      if (!op.name.trim()) throw new Error('Il testo non puo\' essere vuoto')
      await call(account, 'POST', `/checklists/${id(op.checklistId, 'checklist')}/checkItems`, {}, { name: op.name.trim() })
      break
    case 'deleteItem':
      await call(account, 'DELETE', `/checklists/${id(op.checklistId, 'checklist')}/checkItems/${id(op.itemId, 'voce')}`)
      break
    case 'addList':
      await call(account, 'POST', '/checklists', {}, { idCard: card, name: op.name.trim() || 'Checklist' })
      break
    case 'deleteList':
      await call(account, 'DELETE', `/checklists/${id(op.checklistId, 'checklist')}`)
      break
  }
  return trelloChecklists(account, card)
}
