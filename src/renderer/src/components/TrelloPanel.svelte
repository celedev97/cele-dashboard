<script lang="ts">
  import { trelloView } from '../lib/store.svelte'
  import { accounts, cardAccounts } from '../lib/accounts.svelte'
  import { layout } from '../lib/layout.svelte'
  import { trelloDropPos, trelloFilter, trelloGroups, type TrelloGroup } from '../lib/trello'
  import type { TrelloCard } from '@shared/types'
  import Panel from './Panel.svelte'
  import ClaudeButton from './ClaudeButton.svelte'
  import TrelloCardModal from './TrelloCardModal.svelte'
  import MultiClaude from './MultiClaude.svelte'

  let { cardId = '' }: { cardId?: string } = $props()

  const ids = $derived(cardAccounts(cardId, 'trello'))
  const s = $derived(trelloView(ids))
  const multi = $derived(ids.length > 1)

  const str = (k: string, d: string): string => layout.config<string>(cardId, k) || d
  const filters = $derived({
    who: str('who', 'me'),
    people: layout.list(cardId, 'people'),
    boards: layout.list(cardId, 'boards'),
    lists: layout.list(cardId, 'lists'),
    excludeLists: layout.list(cardId, 'excludeLists'),
    labels: layout.list(cardId, 'labels'),
    due: str('due', 'any'),
    search: str('search', '')
  })
  // "me": l'utente Trello dell'account di ogni card
  const meIn = (account?: string): string => s.data?.mes?.[account ?? ''] ?.username ?? s.data?.me.username ?? ''
  const meOf = (c: TrelloCard): string => meIn(c.account)
  // chip delle liste: esclusioni temporanee (non salvate), come gli stati nella card Jira
  let hidden = $state<Set<string>>(new Set())
  // selezione multipla di persone (avatar), salvata nella card: se c'e', sostituisce il filtro "chi"
  // di default (nessuna scelta salvata e filtro "chi" = me): io + non assegnate
  const NONE = '__none'
  const pick = $derived.by(() => {
    if (Array.isArray(layout.config(cardId, 'pick'))) return layout.list(cardId, 'pick')
    if (filters.who !== 'me') return []
    const us = Object.values(s.data?.mes ?? {}).map((m) => m.username)
    return [...(us.length ? us : s.data?.me.username ? [s.data.me.username] : []), NONE]
  })
  const inPick = (c: TrelloCard): boolean => !pick.length || (pick.includes(NONE) && !c.members.length) || c.members.some((m) => pick.includes(m))
  const eff = $derived(pick.length ? { ...filters, who: 'all' } : filters)
  const people = $derived.by(() => {
    const want = filters.boards.map((b) => b.toLowerCase())
    const m = new Map<string, { username: string; fullName: string; avatar?: string }>()
    for (const b of s.data?.boards ?? []) {
      if (want.length && !want.includes(b.name.toLowerCase()) && !want.includes(b.id)) continue
      for (const x of b.members) if (!m.has(x.username)) m.set(x.username, x)
    }
    return [...m.values()].sort((a, b) => a.fullName.localeCompare(b.fullName))
  })
  function togglePick(u: string): void {
    layout.setConfig(cardId, 'pick', pick.includes(u) ? pick.filter((x) => x !== u) : [...pick, u])
  }
  const base = $derived(trelloFilter(s.data?.cards ?? [], eff, meOf, new Set()).filter(inPick))
  const chips = $derived.by(() => {
    const m = new Map<string, { key: string; name: string; n: number }>()
    for (const c of base) {
      const key = `${c.boardId}|${c.list.toLowerCase()}`
      const cur = m.get(key) ?? { key, name: c.list, n: 0 }
      cur.n++
      m.set(key, cur)
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name))
  })
  const visible = $derived(trelloFilter(s.data?.cards ?? [], eff, meOf, hidden).filter(inPick))
  const kanban = $derived(str('view', 'kanban') === 'kanban')
  const by = $derived(str('groupBy', 'list'))
  // con una sola board in vista si mostrano anche le liste vuote (per rilasciarci le card)
  const soloBoard = $derived.by(() => {
    const bs = s.data?.boards ?? []
    const want = filters.boards.map((b) => b.toLowerCase())
    const pick = want.length ? bs.filter((b) => want.includes(b.name.toLowerCase()) || want.includes(b.id)) : bs
    return pick.length === 1 ? pick[0] : null
  })
  const keepList = (name: string): boolean => {
    const l = name.toLowerCase()
    return (!filters.lists.length || filters.lists.map((x) => x.toLowerCase()).includes(l)) && !filters.excludeLists.map((x) => x.toLowerCase()).includes(l) && !(soloBoard && hidden.has(`${soloBoard.id}|${l}`))
  }
  const groups = $derived(trelloGroups(visible, by, kanban ? soloBoard : null, keepList))
  function toggle(key: string): void {
    const n = new Set(hidden)
    if (n.has(key)) n.delete(key)
    else n.add(key)
    hidden = n
  }

  // click su un'etichetta: mostra/nasconde il testo di tutte (come su Trello), ricordato nella card
  const labelText = $derived(layout.config<boolean>(cardId, 'labelText') === true)
  const toggleLabels = (e: Event): void => {
    e.stopPropagation()
    layout.setConfig(cardId, 'labelText', !labelText)
  }

  const dueInfo = (due: string | null, done: boolean): { text: string; cls: string } | null => {
    if (!due) return null
    const d = new Date(due)
    const text = d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
    if (done) return { text, cls: 'done' }
    const diff = d.getTime() - Date.now()
    return { text, cls: diff < 0 ? 'late' : diff < 86_400_000 ? 'soon' : '' }
  }
  const COLORS: Record<string, string> = { green: '#3fb950', yellow: '#d29922', orange: '#e0813a', red: '#f85149', purple: '#a371f7', blue: '#4c8dff', sky: '#38b6e0', lime: '#8bc34a', pink: '#e86fb0', black: '#6b7280' }
  const initials = (n: string): string => n.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()

  async function openClaude(c: TrelloCard, template?: string, folder?: string): Promise<void> {
    const res = await window.api.openTrelloInClaude({ account: c.account, id: c.id, title: c.name, url: c.url, desc: c.desc, board: c.board, list: c.list, labels: c.labels.map((l) => l.name || l.color), due: c.due, template, folder })
    error = res.ok ? null : res.error
  }
  // ---------- selezione multipla (checkbox visibile in hover, o sempre se c'e' una selezione) ----------
  let picked = $state<Record<string, boolean>>({})
  let lastPicked: string | null = null
  const order = $derived(groups.flatMap((g) => g.cards))
  // la selezione segue cio' che e' visibile: filtri o refresh che tolgono una card la deselezionano
  const selected = $derived(order.filter((c) => picked[c.id]))
  function pickOne(e: MouseEvent, id: string): void {
    const on = (e.currentTarget as HTMLInputElement).checked
    const ids = order.map((c) => c.id)
    if (e.shiftKey && lastPicked && ids.includes(lastPicked)) {
      const [a, b] = [ids.indexOf(lastPicked), ids.indexOf(id)].sort((x, y) => x - y)
      for (const k of ids.slice(a, b + 1)) picked[k] = on
    } else picked[id] = on
    lastPicked = id
  }
  const clearPicked = (): void => { picked = {}; lastPicked = null }

  let openId = $state<string | null>(null)
  let error = $state<string | null>(null)

  // spostamento con drag&drop, tra le colonne e dentro la colonna, nella posizione indicata dalla linea
  let dragId = $state<string | null>(null)
  let over = $state('')
  let mark = $state<{ id: string; after: boolean } | null>(null)
  // gli slot compaiono un attimo dopo il dragstart: cambiare il DOM durante l'evento puo' annullare il trascinamento
  let slotsOn = $state(false)
  // quante card nascoste dai filtri stanno tra `c` e la visibile successiva: se ce ne sono, "sotto c" e "sopra la successiva" sono due posti diversi
  function hiddenAfter(g: TrelloGroup, c: TrelloCard): { n: number; next: TrelloCard } | null {
    if (!slotsOn || !g.listId || c.id === dragId) return null
    const shown = g.cards.filter((x) => x.id !== dragId)
    const next = shown[shown.indexOf(c) + 1]
    if (!next) return null
    const n = (s.data?.cards ?? []).filter((x) => x.listId === g.listId && x.id !== dragId && x.pos > c.pos && x.pos < next.pos).length
    return n ? { n, next } : null
  }
  // dove si inserisce: lo slot sotto il puntatore, oppure meta' alta di una card = sopra, meta' bassa = sotto
  function markAt(e: DragEvent, g: TrelloGroup): { id: string; after: boolean } | null {
    const slot = (e.target as Element).closest<HTMLElement>('.slot')
    if (slot) return { id: slot.dataset.id!, after: slot.dataset.after === 'true' }
    const tiles = (e.currentTarget as HTMLElement).querySelectorAll('.tile')
    for (const [i, el] of tiles.entries()) {
      const r = el.getBoundingClientRect()
      if (e.clientY < r.top + r.height / 2) return { id: g.cards[i].id, after: false }
      if (e.clientY <= r.bottom) return { id: g.cards[i].id, after: true }
    }
    const last = g.cards.at(-1)
    return last ? { id: last.id, after: true } : null
  }
  function dragOver(e: DragEvent, g: TrelloGroup): void {
    if (!dragId || !g.listId) return
    e.preventDefault()
    over = g.key
    mark = markAt(e, g)
  }
  async function drop(e: DragEvent, g: TrelloGroup): Promise<void> {
    e.preventDefault()
    const id = dragId
    const at = markAt(e, g)
    dragId = null
    slotsOn = false
    over = ''
    mark = null
    const card = s.data?.cards.find((c) => c.id === id)
    if (!card || !g.listId || at?.id === card.id) return
    if (card.listId === g.listId) {
      // rilasciata dov'era gia' (contando anche le card nascoste)
      if (!at) return
      const full = (s.data?.cards ?? []).filter((c) => c.listId === g.listId).sort((a, b) => a.pos - b.pos).map((c) => c.id)
      const from = full.indexOf(card.id)
      const to = full.indexOf(at.id) + (at.after ? 1 : 0)
      if (to === from || to === from + 1) return
    }
    const pos = trelloDropPos(s.data?.cards ?? [], g.listId, card.id, at?.id ?? null, at?.after ?? true)
    const board = s.data?.boards.find((b) => b.id === g.boardId)
    const list = board?.lists.find((l) => l.id === g.listId)
    if (!board || !list) return
    const crossBoard = board.id !== card.boardId
    s.update((d) => ({ ...d, cards: d.cards.map((c) => (c.id === card.id ? { ...c, pos, listId: list.id, list: list.name, listPos: list.pos, boardId: board.id, board: board.name } : c)) }))
    const res = await window.api.trelloUpdateCard(card.account ?? 'default', { id: card.id, idList: list.id, pos, ...(crossBoard ? { idBoard: board.id } : {}) })
    error = res.ok ? null : res.error
    if (!res.ok || crossBoard) await s.refresh()
  }

  // nuova card in una colonna
  let adding = $state<string | null>(null)
  let newName = $state('')
  async function create(g: TrelloGroup): Promise<void> {
    const name = newName.trim()
    if (!name || !g.listId) return
    // con filtro "me" la card nuova e' assegnata a me, altrimenti sparirebbe subito dalla vista
    const board = s.data?.boards.find((b) => b.id === g.boardId)
    const meId = board?.members.find((m) => m.username === meIn(board.account))?.id
    const res = await window.api.trelloCreateCard(board?.account ?? 'default', g.listId, name, (pick.length ? pick.includes(meIn(board?.account)) : filters.who === 'me') ? meId : undefined)
    error = res.ok ? null : res.error
    if (res.ok) { newName = ''; adding = null; await s.refresh() }
  }
</script>

{#snippet labelsOf(c: TrelloCard)}
  {#if c.labels.length}
    <div class="labs" class:text={labelText}>
      {#each c.labels as l (l.id)}
        <button class="lab" style="background:{COLORS[l.color] ?? '#6b7280'}" title={labelText ? 'Nascondi il testo delle etichette' : (l.name || l.color)} onclick={toggleLabels}>{labelText ? (l.name || l.color) : ''}</button>
      {/each}
    </div>
  {/if}
{/snippet}

<Panel title="{layout.heading(cardId, 'Card Trello')}{s.data ? ` (${visible.length}/${s.data.cards.length})` : ''}" loading={s.loading} error={s.error ?? error} onrefresh={s.refresh}>
  {#if people.length > 0}
    <div class="people" title="Clic per filtrare per persona (selezione multipla)">
      {#each people as p (p.username)}
        <button class="av" class:on={pick.includes(p.username)} title={p.fullName} onclick={() => togglePick(p.username)}>
          {#if p.avatar}<img src="{p.avatar}/50.png" alt={p.fullName} />{:else}{initials(p.fullName)}{/if}
        </button>
      {/each}
      <button class="av none" class:on={pick.includes(NONE)} title="Non assegnate" onclick={() => togglePick(NONE)}>∅</button>
      {#if pick.length}<button class="link reset" onclick={() => layout.setConfig(cardId, 'pick', [])}>tutti</button>{/if}
    </div>
  {/if}
  {#if chips.length > 1}
    <div class="filters" title="Clic su una lista per nasconderla o mostrarla">
      {#each chips as c (c.key)}
        {@const off = hidden.has(c.key)}
        <button class="chip" class:off onclick={() => toggle(c.key)}>{c.name} <b>{c.n}</b></button>
      {/each}
      {#if hidden.size}<button class="link reset" onclick={() => (hidden = new Set())}>ripristina</button>{/if}
    </div>
  {/if}
  {#if kanban}
    <div class="board">
      {#each groups as g (g.key)}
        <div class="col" class:hot={over === g.key} role="presentation"
          ondragover={(e) => dragOver(e, g)}
          ondragleave={(e) => { if (over === g.key && !e.currentTarget.contains(e.relatedTarget as Node | null)) { over = ''; mark = null } }}
          ondrop={(e) => drop(e, g)}>
          <div class="chead">{g.title || 'Card'} <b>{g.cards.length}</b></div>
          <div class="tiles">
            {#each g.cards as c (c.id)}
              {@const due = dueInfo(c.due, c.dueComplete)}
              <div class="tile" role="presentation" draggable="true" class:drag={dragId === c.id}
                class:above={mark?.id === c.id && !mark.after && dragId !== c.id} class:below={mark?.id === c.id && mark.after && dragId !== c.id}
                ondragstart={(e) => { dragId = c.id; setTimeout(() => (slotsOn = dragId !== null), 0); e.dataTransfer?.setData('application/x-trello-card', c.id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move' }}
                ondragend={() => { dragId = null; slotsOn = false; over = ''; mark = null }}>
                {@render labelsOf(c)}
                <div class="trow">
                  <input type="checkbox" class="pick" class:show={selected.length > 0} checked={!!picked[c.id]} onclick={(e) => pickOne(e, c.id)} aria-label="Seleziona {c.name}" />
                  <button class="link title" onclick={() => (openId = c.id)}>{c.name}</button>
                  <ClaudeButton small kind="trello" project={c.board} label="Apri {c.name} in Claude" open={(t, f) => openClaude(c, t, f)} />
                </div>
                {#if due || c.checkTotal || (filters.who !== 'me' && c.memberNames.length) || (multi && c.account)}
                  <div class="foot">
                    {#if due}<span class="due {due.cls}" title="Scadenza">{due.text}</span>{/if}
                    {#if c.checkTotal}<span class="chk" class:full={c.checkDone === c.checkTotal} title="Checklist">☑ {c.checkDone}/{c.checkTotal}</span>{/if}
                    {#if filters.who !== 'me' && c.memberNames.length}<span class="who" title={c.memberNames.join(', ')}>{c.memberNames.map(initials).join(' ')}</span>{/if}
                    {#if multi && c.account}<span class="who" title="Account Trello">{accounts.name('trello', c.account)}</span>{/if}
                  </div>
                {/if}
              </div>
              {@const gap = hiddenAfter(g, c)}
              {#if gap}
                {@const hid = gap.n === 1 ? '1 nascosta' : `${gap.n} nascoste`}
                <div class="slot" data-id={c.id} data-after="true" class:on={mark?.id === c.id && mark.after}>subito sotto quella sopra</div>
                <div class="hid">{hid}</div>
                <div class="slot" data-id={gap.next.id} data-after="false" class:on={mark?.id === gap.next.id && !mark.after}>subito sopra quella sotto</div>
              {/if}
            {/each}
          </div>
          {#if g.listId}
            {#if adding === g.key}
              <input class="newc" placeholder="Titolo della card" bind:value={newName} onkeydown={(e) => { if (e.key === 'Enter') void create(g); if (e.key === 'Escape') adding = null }} />
            {:else}
              <button class="link addc" onclick={() => { adding = g.key; newName = '' }}>+ Aggiungi card</button>
            {/if}
          {/if}
        </div>
      {:else}
        <p class="empty">Nessuna card con questi filtri</p>
      {/each}
    </div>
  {:else}
    {#each groups as g (g.key)}
      {#if g.title}<div class="ghead">{g.title} <b>{g.cards.length}</b></div>{/if}
      <ul>
        {#each g.cards as c (c.id)}
          {@const due = dueInfo(c.due, c.dueComplete)}
          <li>
            <input type="checkbox" class="pick" class:show={selected.length > 0} checked={!!picked[c.id]} onclick={(e) => pickOne(e, c.id)} aria-label="Seleziona {c.name}" />
            <ClaudeButton small kind="trello" project={c.board} label="Apri {c.name} in Claude" open={(t, f) => openClaude(c, t, f)} />
            <div class="main">
              <button class="link title" onclick={() => (openId = c.id)}>{c.name}</button>
              <div class="meta">
                {c.board}{filters.who !== 'me' && c.memberNames.length ? ` · ${c.memberNames.join(', ')}` : ''}
                {#if c.checkTotal}<span class="chk" class:full={c.checkDone === c.checkTotal}>☑ {c.checkDone}/{c.checkTotal}</span>{/if}
              </div>
              {@render labelsOf(c)}
            </div>
            {#if due}<span class="due {due.cls}" title="Scadenza">{due.text}</span>{/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">Nessuna card con questi filtri</p>
    {/each}
  {/if}
{#if selected.length}<MultiClaude cards={selected.map((c) => ({ title: c.name, url: c.url, board: c.board, list: c.list }))} onclear={clearPicked} onerror={(m) => (error = m)} />{/if}
</Panel>

{#if openId}<TrelloCardModal id={openId} onclose={() => (openId = null)} />{/if}

<style>
  .filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; align-items: center; }
  .people { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 8px; align-items: center; }
  .av { width: 28px; height: 28px; padding: 0; border-radius: 50%; overflow: hidden; font-size: 11px; font-weight: 600; opacity: .5; border: 2px solid transparent; display: grid; place-items: center; }
  .av img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .av:hover { opacity: .85; }
  .av.none { border: 2px dashed var(--border); background: none; color: var(--muted); }
  .av.on { opacity: 1; border-color: var(--accent); }
  .chip { border-radius: 999px; font-size: 12px; padding: 1px 10px; }
  .chip b { font-weight: 500; opacity: .7; margin-left: 2px; }
  .chip.off { color: var(--muted); text-decoration: line-through; background: none; }
  .reset { font-size: 12px; }
  .pick { width: 14px; height: 14px; margin: 2px 0 0; flex: none; opacity: 0; cursor: pointer; accent-color: var(--accent); }
  .tile:hover .pick, li:hover .pick, .pick.show, .pick:focus-visible { opacity: 1; }
  .ghead { font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); margin: 8px 0 2px; }
  .ghead b { font-weight: 500; opacity: .7; }
  ul { list-style: none; margin: 0; padding: 0; overflow: auto; }
  li { display: flex; gap: 8px; align-items: center; padding: 7px 2px; border-top: 1px solid var(--border); }
  .main { flex: 1; min-width: 0; }
  .title { text-align: left; min-width: 0; overflow-wrap: anywhere; }
  .meta { font-size: 12px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .labs { display: flex; flex-wrap: wrap; gap: 3px; margin: 2px 0; }
  .lab { border: 0; border-radius: 4px; height: 8px; min-width: 32px; padding: 0; cursor: pointer; color: #fff; font-size: 11px; line-height: 1; }
  .labs.text .lab { height: auto; min-width: 0; padding: 3px 7px; font-weight: 600; }
  .due { font-size: 11px; border-radius: 6px; padding: 1px 7px; background: #232733; color: var(--muted); white-space: nowrap; }
  .due.late { background: #3a1f1f; color: #f09a94; }
  .due.soon { background: #3a2f17; color: #f2c46d; }
  .due.done { background: #173226; color: #7fd2a4; text-decoration: line-through; }
  .chk { font-size: 11px; color: var(--muted); }
  .chk.full { color: #7fd2a4; }
  .empty { color: var(--muted); }
  .board { display: flex; gap: 10px; overflow-x: auto; align-items: flex-start; padding-bottom: 6px; }
  .col { flex: 0 0 250px; background: #181b22; border: 1px solid var(--border); border-radius: 10px; padding: 8px; display: flex; flex-direction: column; gap: 8px; max-height: 560px; }
  .col.hot { border-color: var(--accent); background: #1b2230; }
  .chead { font-size: 12px; font-weight: 600; padding: 0 2px; }
  .chead b { font-weight: 500; opacity: .6; margin-left: 4px; }
  .tiles { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; min-height: 8px; }
  .tile { background: var(--panel); border: 1px solid var(--border); border-radius: 8px; padding: 7px 8px; display: flex; flex-direction: column; gap: 5px; cursor: grab; }
  .tile.drag { opacity: .4; }
  .slot { border: 1px dashed var(--border); border-radius: 6px; padding: 5px; text-align: center; font-size: 11px; color: var(--muted); }
  .slot.on { border-color: var(--accent); color: var(--accent); background: rgba(110, 168, 254, .15); }
  .hid { font-size: 10px; text-align: center; color: var(--muted); opacity: .7; }
  .tile.above { box-shadow: inset 0 3px 0 var(--accent); }
  .tile.below { box-shadow: inset 0 -3px 0 var(--accent); }
  .tile .title { font-size: 13px; line-height: 1.3; }
  .trow { display: flex; gap: 4px; align-items: flex-start; justify-content: space-between; }
  .trow .title { flex: 1; min-width: 0; }
  .foot { display: flex; gap: 8px; align-items: center; }
  .who { font-size: 11px; color: var(--muted); }
  .addc { text-align: left; font-size: 12px; color: var(--muted); }
  .newc { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 5px 8px; font: inherit; font-size: 13px; }
</style>
