<script lang="ts">
  import { trello as s } from '../lib/store.svelte'
  import type { TrelloCard, TrelloChecklist, TrelloChecklistOp } from '@shared/types'
  import Modal from './Modal.svelte'
  import ClaudeButton from './ClaudeButton.svelte'

  let { id, onclose }: { id: string; onclose: () => void } = $props()

  const card = $derived(s.data?.cards.find((c) => c.id === id) ?? null)
  const board = $derived(s.data?.boards.find((b) => b.id === card?.boardId) ?? null)
  // le scritture vanno all'account da cui arriva la card
  const acc = $derived(card?.account ?? 'default')
  let error = $state<string | null>(null)
  async function openClaude(c: TrelloCard, template?: string, folder?: string): Promise<void> {
    const res = await window.api.openTrelloInClaude({ account: c.account, id: c.id, title: c.name, url: c.url, desc: c.desc, board: c.board, list: c.list, labels: c.labels.map((l) => l.name || l.color), due: c.due, template, folder })
    error = res.ok ? null : res.error
  }

  // copie di lavoro di titolo e descrizione: si salvano all'uscita dal campo / con il pulsante
  // svelte-ignore state_referenced_locally
  let name = $state(card?.name ?? '')
  // svelte-ignore state_referenced_locally
  let desc = $state(card?.desc ?? '')
  const descDirty = $derived(desc !== (card?.desc ?? ''))

  const COLORS: Record<string, string> = { green: '#3fb950', yellow: '#d29922', orange: '#e0813a', red: '#f85149', purple: '#a371f7', blue: '#4c8dff', sky: '#38b6e0', lime: '#8bc34a', pink: '#e86fb0', black: '#6b7280' }

  /** applica subito in locale e manda a Trello; se fallisce ricarica lo stato vero */
  async function patch(local: Partial<TrelloCard>, remote: Parameters<typeof window.api.trelloUpdateCard>[1]): Promise<void> {
    s.update((d) => ({ ...d, cards: d.cards.map((c) => (c.id === id ? { ...c, ...local } : c)) }))
    const res = await window.api.trelloUpdateCard(acc, remote)
    error = res.ok ? null : res.error
    if (!res.ok) await s.refresh()
  }
  const saveName = (): Promise<void> | void => {
    const n = name.trim()
    if (!card || !n) { name = card?.name ?? ''; return }
    if (n !== card.name) return patch({ name: n }, { id, name: n })
  }
  const saveDesc = (): Promise<void> => patch({ desc }, { id, desc })

  async function moveList(listId: string): Promise<void> {
    const l = board?.lists.find((x) => x.id === listId)
    if (l && card && l.id !== card.listId) await patch({ listId: l.id, list: l.name, listPos: l.pos }, { id, idList: l.id })
  }
  function toggleLabel(lid: string): void {
    if (!card || !board) return
    const has = card.labels.some((l) => l.id === lid)
    const labels = has ? card.labels.filter((l) => l.id !== lid) : [...card.labels, board.labels.find((l) => l.id === lid)!]
    void patch({ labels }, { id, idLabels: labels.map((l) => l.id) })
  }
  function toggleMember(mid: string): void {
    if (!card || !board) return
    const ids = card.memberIds.includes(mid) ? card.memberIds.filter((x) => x !== mid) : [...card.memberIds, mid]
    const ms = ids.map((i) => board.members.find((m) => m.id === i)).filter((m) => !!m)
    void patch({ memberIds: ids, members: ms.map((m) => m.username), memberNames: ms.map((m) => m.fullName) }, { id, idMembers: ids })
  }
  // scadenza: datetime-local (ora locale) <-> ISO
  const toLocal = (iso: string | null): string => {
    if (!iso) return ''
    const d = new Date(iso)
    const p = (n: number): string => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
  }
  function setDue(v: string): void {
    const iso = v ? new Date(v).toISOString() : null
    void patch({ due: iso, ...(iso ? {} : { dueComplete: false }) }, { id, due: iso })
  }

  // checklist: caricate all'apertura, ogni operazione ritorna l'elenco aggiornato
  let lists = $state<TrelloChecklist[] | null>(null)
  let clError = $state<string | null>(null)
  $effect(() => {
    void window.api.trelloChecklists(acc, id).then((r) => {
      if (r.ok) lists = r.data
      else clError = r.error
    })
  })
  async function op(o: TrelloChecklistOp): Promise<void> {
    const res = await window.api.trelloChecklistOp(acc, o)
    if (!res.ok) { clError = res.error; return }
    clError = null
    lists = res.data
    const total = res.data.reduce((n, l) => n + l.items.length, 0)
    const done = res.data.reduce((n, l) => n + l.items.filter((i) => i.done).length, 0)
    s.update((d) => ({ ...d, cards: d.cards.map((c) => (c.id === id ? { ...c, checkTotal: total, checkDone: done } : c)) }))
  }
  function toggleItem(itemId: string, done: boolean): void {
    // aggiornamento immediato della spunta, poi la risposta di Trello
    if (lists) lists = lists.map((l) => ({ ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, done } : i)) }))
    void op({ kind: 'toggleItem', cardId: id, itemId, done })
  }
  let newItem = $state<Record<string, string>>({})
  let newList = $state('')
  const pct = (l: TrelloChecklist): number => (l.items.length ? Math.round((l.items.filter((i) => i.done).length / l.items.length) * 100) : 0)
</script>

<Modal title={card ? `${card.board} › ${card.list}` : 'Card Trello'} {onclose} wide>
  {#snippet actions()}
    {#if card}<ClaudeButton small kind="trello" project={card.board} label="Apri la card in Claude" open={(t, f) => openClaude(card, t, f)} />{/if}
    {#if card}<button class="expand" title="Apri la card su Trello nel browser" aria-label="Apri la card su Trello nel browser" onclick={() => window.api.openExternal(card.url)}>⤢ Espandi</button>{/if}
  {/snippet}
  {#if !card}
    <p class="muted">Questa card non e' piu' disponibile (spostata, archiviata o fuori dai tuoi dati).</p>
  {:else}
    {#if error}<p class="err">{error}</p>{/if}
    <input class="name" bind:value={name} onblur={saveName} onkeydown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur() }} aria-label="Titolo" />

    <div class="grid">
      <div class="left">
        <h3>Descrizione</h3>
        <textarea rows="6" bind:value={desc} placeholder="Aggiungi una descrizione..."></textarea>
        {#if descDirty}<div class="row"><button class="primary" onclick={saveDesc}>Salva descrizione</button><button onclick={() => (desc = card.desc)}>Annulla</button></div>{/if}

        <h3>Checklist</h3>
        {#if clError}<p class="err">{clError}</p>{/if}
        {#if !lists && !clError}<p class="muted">Carico...</p>{/if}
        {#each lists ?? [] as l (l.id)}
          <div class="cl">
            <div class="clh"><b>{l.name}</b><span class="muted">{pct(l)}%</span><span class="grow"></span><button class="x" title="Elimina checklist" onclick={() => { if (confirm(`Eliminare la checklist "${l.name}"?`)) void op({ kind: 'deleteList', cardId: id, checklistId: l.id }) }}>✕</button></div>
            <div class="bar"><div style="width:{pct(l)}%"></div></div>
            {#each l.items as i (i.id)}
              <div class="item">
                <label class:done={i.done}><input type="checkbox" checked={i.done} onchange={(e) => toggleItem(i.id, e.currentTarget.checked)} /> {i.name}</label>
                <button class="x" title="Elimina voce" onclick={() => op({ kind: 'deleteItem', cardId: id, checklistId: l.id, itemId: i.id })}>✕</button>
              </div>
            {/each}
            <input class="add" placeholder="Aggiungi una voce (Invio)" bind:value={newItem[l.id]} onkeydown={(e) => { if (e.key === 'Enter' && newItem[l.id]?.trim()) { void op({ kind: 'addItem', cardId: id, checklistId: l.id, name: newItem[l.id] }); newItem[l.id] = '' } }} />
          </div>
        {/each}
        <input class="add" placeholder="Nuova checklist (Invio)" bind:value={newList} onkeydown={(e) => { if (e.key === 'Enter') { void op({ kind: 'addList', cardId: id, name: newList }); newList = '' } }} />
      </div>

      <div class="right">
        <h3>Lista</h3>
        <select value={card.listId} onchange={(e) => moveList(e.currentTarget.value)}>
          {#each board?.lists ?? [] as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
        </select>

        <h3>Etichette</h3>
        <div class="tags">
          {#each board?.labels ?? [] as l (l.id)}
            {@const on = card.labels.some((x) => x.id === l.id)}
            <button class="lbl" class:on style="background:{COLORS[l.color] ?? '#6b7280'}" onclick={() => toggleLabel(l.id)}>{on ? '✓ ' : ''}{l.name || l.color}</button>
          {:else}<span class="muted">Nessuna etichetta nella board</span>{/each}
        </div>

        <h3>Membri</h3>
        <div class="tags">
          {#each board?.members ?? [] as m (m.id)}
            {@const on = card.memberIds.includes(m.id)}
            <button class="mem" class:on onclick={() => toggleMember(m.id)}>{on ? '✓ ' : ''}{m.fullName}</button>
          {/each}
        </div>

        <h3>Scadenza</h3>
        <input type="datetime-local" value={toLocal(card.due)} onchange={(e) => setDue(e.currentTarget.value)} />
        {#if card.due}
          <label class="inl"><input type="checkbox" checked={card.dueComplete} onchange={(e) => patch({ dueComplete: e.currentTarget.checked }, { id, dueComplete: e.currentTarget.checked })} /> Completata</label>
        {/if}

      </div>
    </div>
  {/if}
</Modal>

<style>
  .name { width: 100%; font-size: 17px; font-weight: 600; background: transparent; color: var(--text); border: 1px solid transparent; border-radius: 6px; padding: 5px 8px; margin-bottom: 8px; }
  .name:hover, .name:focus { border-color: var(--border); background: var(--bg); }
  .grid { display: grid; grid-template-columns: 1fr 220px; gap: 18px; }
  @media (max-width: 640px) { .grid { grid-template-columns: 1fr; } }
  h3 { margin: 14px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
  h3:first-child { margin-top: 0; }
  textarea, select, input[type='datetime-local'], .add { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; font-size: 13px; }
  textarea { resize: vertical; }
  .row { display: flex; gap: 8px; margin-top: 6px; }
  .primary { border-color: var(--accent); }
  .muted { color: var(--muted); font-size: 13px; }
  .err { color: var(--bad); font-size: 13px; margin: 0 0 8px; }
  .cl { margin-bottom: 12px; }
  .clh { display: flex; gap: 8px; align-items: center; }
  .grow { flex: 1; }
  .bar { height: 6px; background: #232733; border-radius: 3px; margin: 5px 0 6px; overflow: hidden; }
  .bar div { height: 100%; background: #3fb950; }
  .item { display: flex; align-items: center; gap: 6px; padding: 2px 0; }
  .item label { flex: 1; display: flex; gap: 8px; align-items: flex-start; font-size: 13px; }
  .item label.done { color: var(--muted); text-decoration: line-through; }
  .x { padding: 0 6px; border: 0; background: none; color: var(--muted); }
  .x:hover { color: var(--bad); }
  .add { margin-top: 4px; }
  .tags { display: flex; flex-wrap: wrap; gap: 4px; }
  .lbl { border: 0; color: #fff; font-size: 12px; font-weight: 600; border-radius: 5px; padding: 3px 8px; opacity: .55; }
  .lbl.on { opacity: 1; }
  .mem { font-size: 12px; padding: 2px 8px; }
  .mem.on { border-color: var(--accent); }
  .inl { display: flex; gap: 6px; align-items: center; font-size: 13px; margin-top: 6px; }
  .expand { font-size: 12px; padding: 2px 10px; }
</style>
