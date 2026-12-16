<script lang="ts">
  import { jiraView } from '../lib/store.svelte'
  import { accounts, cardAccounts } from '../lib/accounts.svelte'
  import { views, filterByView, baseIssues, hiddenFor } from '../lib/views.svelte'
  import { layout } from '../lib/layout.svelte'
  import { statusColors } from '../lib/badge'
  import Panel from './Panel.svelte'
  import ClaudeButton from './ClaudeButton.svelte'
  import MultiClaude from './MultiClaude.svelte'

  let { cardId = '' }: { cardId?: string } = $props()

  const ids = $derived(cardAccounts(cardId, 'jira'))
  const s = $derived(jiraView(ids))
  // con piu' account nella card ogni riga dice da quale arriva
  const multi = $derived(ids.length > 1)

  // la vista e' una scelta di questa card (salvata nella sua config); i chip di stato sono solo temporanei
  // viste mostrate in questa card: quelle spuntate nelle sue opzioni (nessuna = tutte)
  const shown = $derived.by(() => {
    const ids = layout.list(cardId, 'viewIds')
    const l = views.list.filter((v) => ids.includes(v.id))
    return l.length ? l : views.list
  })
  const active = $derived(shown.find((v) => v.id === layout.config<string>(cardId, 'viewId')) ?? shown[0] ?? null)
  let override = $state<string[] | null>(null)
  function pick(id: string): void {
    override = null
    layout.setConfig(cardId, 'viewId', id)
  }

  function dragStart(e: DragEvent, key: string, summary: string): void {
    e.dataTransfer?.setData('application/x-jira', JSON.stringify({ key, summary }))
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
  }

  let claudeError = $state<string | null>(null)
  async function openClaude(key: string, summary: string, template?: string, folder?: string): Promise<void> {
    const res = await window.api.openInClaude({ key, summary, template, folder })
    claudeError = res.ok ? null : res.error
  }

  // chip: stati presenti nei progetti della vista (con le esclusioni correnti applicate sopra)
  const chips = $derived.by(() => {
    const v = active
    const base = v ? baseIssues(s.data ?? [], v) : (s.data ?? [])
    const counts = new Map<string, { n: number; cat: string }>()
    for (const i of base) counts.set(i.status, { n: (counts.get(i.status)?.n ?? 0) + 1, cat: i.statusCategory })
    return [...counts].sort((a, b) => a[0].localeCompare(b[0]))
  })
  const hidden = $derived(override ? new Set(override.map((x) => x.toLowerCase())) : active ? hiddenFor(active, s.data ?? []) : new Set<string>())
  const visible = $derived(active ? filterByView(s.data ?? [], active, hidden) : (s.data ?? []))
  const showEpic = $derived(layout.config<string>(cardId, 'showEpic') === 'yes')
  const groupEpic = $derived(showEpic && layout.config<string>(cardId, 'groupEpic') === 'yes')
  // gruppi per epica (ordine di prima comparsa); le storie senza epica vanno in fondo
  const epicGroups = $derived.by(() => {
    const m = new Map<string, { key: string; name: string; url: string; items: typeof visible }>()
    const none: typeof visible = []
    for (const i of visible) {
      if (!i.epicKey) { none.push(i); continue }
      const g = m.get(i.epicKey) ?? { key: i.epicKey, name: i.epicName ?? i.epicKey, url: i.url.replace(/\/browse\/.*$/, '/browse/' + i.epicKey), items: [] }
      g.items.push(i)
      m.set(i.epicKey, g)
    }
    return { groups: [...m.values()], none }
  })
  // ---------- selezione multipla (checkbox visibile in hover, o sempre se c'e' una selezione) ----------
  let picked = $state<Record<string, boolean>>({})
  let lastPicked: string | null = null
  // ordine come mostrato (anche raggruppato per epica): serve a shift+clic per gli intervalli
  const order = $derived(groupEpic ? [...epicGroups.groups.flatMap((g) => g.items), ...epicGroups.none] : visible)
  // la selezione segue cio' che e' visibile: filtri o refresh che tolgono una storia la deselezionano
  const selected = $derived(order.filter((i) => picked[i.key]))
  function pickOne(e: MouseEvent, key: string): void {
    const on = (e.currentTarget as HTMLInputElement).checked
    const keys = order.map((i) => i.key)
    if (e.shiftKey && lastPicked && keys.includes(lastPicked)) {
      const [a, b] = [keys.indexOf(lastPicked), keys.indexOf(key)].sort((x, y) => x - y)
      for (const k of keys.slice(a, b + 1)) picked[k] = on
    } else picked[key] = on
    lastPicked = key
  }
  function pickGroup(items: typeof visible, on: boolean): void {
    for (const i of items) picked[i.key] = on
  }
  const clearPicked = (): void => { picked = {}; lastPicked = null }

  function toggleStatus(status: string): void {
    const set = new Set(hidden)
    const k = status.toLowerCase()
    if (set.has(k)) set.delete(k)
    else set.add(k)
    override = [...set]
  }
</script>

{#snippet row(i: (typeof visible)[number])}
  {@const col = statusColors(i.status, i.statusCategory)}
  <input type="checkbox" class="pick" class:show={selected.length > 0} checked={!!picked[i.key]} onclick={(e) => pickOne(e, i.key)} aria-label="Seleziona {i.key}" />
  <ClaudeButton kind="issue" project={i.project} label="Apri {i.key} in Claude" open={(t, f) => openClaude(i.key, i.summary, t, f)} />
  <button class="link key" onclick={() => window.api.openExternal(i.url)}>{i.key}</button>
  <span class="sum">{i.summary}{#if showEpic && !groupEpic && i.epicName}<span class="epic" title="Epica {i.epicKey}">{i.epicName}</span>{/if}</span>
  <span class="badge" style="background:{col.bg};color:{col.fg}">{i.status}</span>
  {#if multi && i.account}<span class="acc" title="Account Jira">{accounts.name('jira', i.account)}</span>{/if}
{/snippet}

<Panel title="{layout.heading(cardId, 'Jira')}{s.data ? ` (${visible.length}/${s.data.length})` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if shown.length > 1}
    <div class="tabs" role="tablist" aria-label="Viste Jira">
      {#each shown as v (v.id)}
        <button role="tab" aria-selected={active?.id === v.id} class="tab" class:on={active?.id === v.id} onclick={() => pick(v.id)}
          title={v.changedThisWeek ? `${v.name}: stato cambiato questa settimana` : v.name}>
          {#if v.icon}<span class="ic">{v.icon}</span>{/if}{v.name}<b>{s.data ? filterByView(s.data, v).length : ''}</b>
        </button>
      {/each}
    </div>
  {/if}
  {#if chips.length}
    <div class="filters" title="Clic su uno stato per escluderlo o includerlo">
      {#each chips as [status, c] (status)}
        {@const col = statusColors(status, c.cat)}
        {@const off = hidden.has(status.toLowerCase())}
        <button class="chip" class:off style={off ? '' : `background:${col.bg};color:${col.fg};border-color:transparent`} onclick={() => toggleStatus(status)}>{status} <b>{c.n}</b></button>
      {/each}
      {#if override}<button class="link reset" onclick={() => (override = null)}>ripristina vista</button>{/if}
    </div>
  {/if}
  {#if claudeError}<p class="err">{claudeError}</p>{/if}
  <ul>
    {#if groupEpic}
      {#each [...epicGroups.groups, ...(epicGroups.none.length ? [{ key: '', name: 'Senza epica', url: '', items: epicGroups.none }] : [])] as g (g.key)}
        <li class="egroup">
          <div class="ehead">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z" /></svg>
            <input type="checkbox" class="pick" class:show={selected.length > 0} checked={g.items.every((x) => picked[x.key])} onclick={(e) => pickGroup(g.items, (e.currentTarget as HTMLInputElement).checked)} aria-label="Seleziona tutte le storie di {g.name}" />
            {#if g.key}<button class="link" onclick={() => window.api.openExternal(g.url)} title={g.key}>{g.name}</button>{:else}{g.name}{/if}
            <b>{g.items.length}</b>
          </div>
          {#each g.items as i (i.key)}
            <div class="erow" draggable="true" role="listitem" ondragstart={(e) => dragStart(e, i.key, i.summary)} title="Trascina su Toggl per creare una entry">{@render row(i)}</div>
          {/each}
        </li>
      {:else}
        <li class="empty">Nessuna issue con questi filtri</li>
      {/each}
    {:else}
      {#each visible as i (i.key)}
        <li draggable="true" ondragstart={(e) => dragStart(e, i.key, i.summary)} title="Trascina su Toggl per creare una entry">{@render row(i)}</li>
      {:else}
        <li class="empty">Nessuna issue con questi filtri</li>
      {/each}
    {/if}
  </ul>
  {#if selected.length}<MultiClaude issues={selected.map((i) => ({ key: i.key, summary: i.summary }))} onclear={clearPicked} onerror={(m) => (claudeError = m)} />{/if}
</Panel>

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 2px; margin-bottom: 10px; border-bottom: 1px solid var(--border); }
  .tab { background: none; border: 0; border-bottom: 2px solid transparent; border-radius: 0; padding: 5px 10px; color: var(--muted); font: inherit; font-size: 13px; cursor: pointer; display: inline-flex; gap: 6px; align-items: center; margin-bottom: -1px; }
  .tab:hover { color: var(--text); }
  .tab.on { color: var(--text); border-bottom-color: var(--accent); }
  .tab b { font-weight: 500; font-size: 12px; opacity: .65; }
  .filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; align-items: center; }
  .chip { border-radius: 999px; font-size: 12px; padding: 1px 10px; }
  .chip b { font-weight: 500; opacity: .7; margin-left: 2px; }
  .chip.off { color: var(--muted); text-decoration: line-through; background: none; }
  .pick { width: 14px; height: 14px; margin: 0; flex: none; opacity: 0; cursor: pointer; accent-color: var(--accent); }
  li:hover .pick, .erow:hover .pick, .ehead:hover .pick, .pick.show, .pick:focus-visible { opacity: 1; }
  .reset { font-size: 12px; }
  .err { color: var(--bad); font-size: 13px; margin: 0 0 8px; }
  ul { list-style: none; margin: 0; padding: 0; overflow: auto; }
  li { cursor: grab; display: flex; gap: 8px; align-items: center; padding: 7px 2px; border-top: 1px solid var(--border); }
  li.egroup { display: block; padding: 6px 0 2px; cursor: default; }
  .ehead { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #b9a2ff; margin-bottom: 2px; }
  .ehead b { font-weight: 500; opacity: .65; }
  .erow { cursor: grab; display: flex; gap: 8px; align-items: center; padding: 6px 0 6px 10px; margin-left: 6px; border-left: 2px solid #4a3a85; }
  .acc { font-size: 11px; border-radius: 6px; padding: 1px 6px; border: 1px solid var(--border); color: var(--muted); white-space: nowrap; }
  .epic { margin-left: 8px; font-size: 11px; border-radius: 6px; padding: 1px 6px; background: #2a2147; color: #b9a2ff; white-space: nowrap; }
  .empty { color: var(--muted); }
  .key { width: 76px; color: var(--muted); font-size: 12px; flex: none; }
  .sum { flex: 1; min-width: 0; }
  .badge { font-size: 11px; border-radius: 6px; padding: 1px 7px; white-space: nowrap; }
</style>
