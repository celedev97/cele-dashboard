<script lang="ts">
  import { jiraView } from '../lib/store.svelte'
  import { accounts, cardAccounts } from '../lib/accounts.svelte'
  import { views, filterByView, hiddenFor } from '../lib/views.svelte'
  import { layout } from '../lib/layout.svelte'
  import { statusColors } from '../lib/badge'
  import Panel from './Panel.svelte'
  import ClaudeButton from './ClaudeButton.svelte'
  import MultiClaude from './MultiClaude.svelte'
  import type { JiraIssue } from '@shared/types'

  let { cardId = '' }: { cardId?: string } = $props()

  const ids = $derived(cardAccounts(cardId, 'jira'))
  const s = $derived(jiraView(ids))
  const multi = $derived(ids.length > 1)

  // viste come nella card a lista: quelle spuntate nelle opzioni (nessuna = tutte)
  const shown = $derived.by(() => {
    const sel = layout.list(cardId, 'viewIds')
    const l = views.list.filter((v) => sel.includes(v.id))
    return l.length ? l : views.list
  })
  const active = $derived(shown.find((v) => v.id === layout.config<string>(cardId, 'viewId')) ?? shown[0] ?? null)
  const pick = (id: string): void => layout.setConfig(cardId, 'viewId', id)

  const visible = $derived(active ? filterByView(s.data ?? [], active, hiddenFor(active, s.data ?? [])) : (s.data ?? []))
  const showEpic = $derived(layout.config<string>(cardId, 'showEpic') === 'yes')

  // una colonna per stato presente: prima da fare, poi in corso, poi chiusi
  const CAT = ['new', 'indeterminate', 'done']
  const columns = $derived.by(() => {
    const m = new Map<string, { status: string; cat: string; items: JiraIssue[] }>()
    for (const i of visible) {
      const k = i.status.toLowerCase()
      const c = m.get(k) ?? { status: i.status, cat: i.statusCategory, items: [] }
      c.items.push(i)
      m.set(k, c)
    }
    const rank = (c: string): number => { const r = CAT.indexOf(c); return r < 0 ? 1 : r }
    return [...m.values()].sort((a, b) => rank(a.cat) - rank(b.cat) || a.status.localeCompare(b.status))
  })

  let error = $state<string | null>(null)
  async function openClaude(i: JiraIssue, template?: string, folder?: string): Promise<void> {
    const res = await window.api.openInClaude({ key: i.key, summary: i.summary, template, folder })
    error = res.ok ? null : res.error
  }

  // ---------- selezione multipla ----------
  let picked = $state<Record<string, boolean>>({})
  let lastPicked: string | null = null
  const order = $derived(columns.flatMap((c) => c.items))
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
  const clearPicked = (): void => { picked = {}; lastPicked = null }

  // ---------- drag&drop tra colonne = cambio di stato (transizione verso quello stato) ----------
  let dragKey = $state<string | null>(null)
  let over = $state('')
  function dragStart(e: DragEvent, i: JiraIssue): void {
    dragKey = i.key
    e.dataTransfer?.setData('application/x-jira', JSON.stringify({ key: i.key, summary: i.summary }))
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove'
  }
  async function drop(e: DragEvent, status: string): Promise<void> {
    e.preventDefault()
    const key = dragKey
    dragKey = null
    over = ''
    const issue = (s.data ?? []).find((i) => i.key === key)
    if (!issue || issue.status.toLowerCase() === status.toLowerCase()) return
    const acc = issue.account ?? 'default'
    const list = await window.api.jiraTransitions(acc, issue.key)
    if (!list.ok) { error = `${issue.key}: ${list.error}`; return }
    const t = list.data.find((x) => x.to.toLowerCase() === status.toLowerCase())
    if (!t) { error = `${issue.key}: nessuna transizione verso "${status}"`; return }
    const res = await window.api.jiraTransition(acc, issue.key, t.id)
    error = res.ok ? null : `${issue.key}: ${res.error}`
    if (res.ok) s.update((d) => d.map((x) => (x.key === issue.key && x.account === issue.account ? { ...x, status: t.to, statusCategory: t.toCategory, statusChangedThisWeek: true } : x)))
    await s.refresh()
  }
</script>

<Panel title="{layout.heading(cardId, 'Kanban Jira')}{s.data ? ` (${visible.length}/${s.data.length})` : ''}" loading={s.loading} error={s.error ?? error} onrefresh={s.refresh}>
  {#if shown.length > 1}
    <div class="tabs" role="tablist" aria-label="Viste Jira">
      {#each shown as v (v.id)}
        <button role="tab" aria-selected={active?.id === v.id} class="tab" class:on={active?.id === v.id} onclick={() => pick(v.id)} title={v.name}>
          {#if v.icon}<span class="ic">{v.icon}</span>{/if}{v.name}<b>{s.data ? filterByView(s.data, v).length : ''}</b>
        </button>
      {/each}
    </div>
  {/if}
  <div class="board">
    {#each columns as c (c.status)}
      {@const col = statusColors(c.status, c.cat)}
      <div class="col" class:hot={over === c.status} role="presentation"
        ondragover={(e) => { if (dragKey) { e.preventDefault(); over = c.status } }}
        ondragleave={(e) => { if (over === c.status && !e.currentTarget.contains(e.relatedTarget as Node | null)) over = '' }}
        ondrop={(e) => drop(e, c.status)}>
        <div class="chead"><span class="dot" style="background:{col.bg}"></span>{c.status} <b>{c.items.length}</b></div>
        <div class="tiles">
          {#each c.items as i (i.key)}
            <div class="tile" role="presentation" draggable="true" class:drag={dragKey === i.key}
              ondragstart={(e) => dragStart(e, i)} ondragend={() => { dragKey = null; over = '' }}>
              <div class="trow">
                <input type="checkbox" class="pick" class:show={selected.length > 0} checked={!!picked[i.key]} onclick={(e) => pickOne(e, i.key)} aria-label="Seleziona {i.key}" />
                <button class="link key" onclick={() => window.api.openExternal(i.url)}>{i.key}</button>
                <span class="sp"></span>
                <ClaudeButton small kind="issue" project={i.project} label="Apri {i.key} in Claude" open={(t, f) => openClaude(i, t, f)} />
              </div>
              <div class="sum">{i.summary}</div>
              {#if (showEpic && i.epicName) || (multi && i.account)}
                <div class="foot">
                  {#if showEpic && i.epicName}<span class="epic" title="Epica {i.epicKey}">{i.epicName}</span>{/if}
                  {#if multi && i.account}<span class="acc" title="Account Jira">{accounts.name('jira', i.account)}</span>{/if}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {:else}
      <p class="empty">Nessuna issue con questi filtri</p>
    {/each}
  </div>
  {#if selected.length}<MultiClaude issues={selected.map((i) => ({ key: i.key, summary: i.summary }))} onclear={clearPicked} onerror={(m) => (error = m)} />{/if}
</Panel>

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 2px; margin-bottom: 10px; border-bottom: 1px solid var(--border); }
  .tab { background: none; border: 0; border-bottom: 2px solid transparent; border-radius: 0; padding: 5px 10px; color: var(--muted); font: inherit; font-size: 13px; cursor: pointer; display: inline-flex; gap: 6px; align-items: center; margin-bottom: -1px; }
  .tab:hover { color: var(--text); }
  .tab.on { color: var(--text); border-bottom-color: var(--accent); }
  .tab b { font-weight: 500; font-size: 12px; opacity: .65; }
  .board { display: flex; gap: 10px; overflow-x: auto; align-items: flex-start; padding-bottom: 6px; }
  .col { flex: 0 0 250px; background: #181b22; border: 1px solid var(--border); border-radius: 10px; padding: 8px; display: flex; flex-direction: column; gap: 8px; max-height: 560px; }
  .col.hot { border-color: var(--accent); background: #1b2230; }
  .chead { font-size: 12px; font-weight: 600; padding: 0 2px; display: flex; align-items: center; gap: 6px; }
  .chead b { font-weight: 500; opacity: .6; }
  .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .tiles { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; min-height: 8px; }
  .tile { background: var(--panel); border: 1px solid var(--border); border-radius: 8px; padding: 7px 8px; display: flex; flex-direction: column; gap: 5px; cursor: grab; }
  .tile.drag { opacity: .4; }
  .trow { display: flex; gap: 6px; align-items: center; }
  .sp { flex: 1; }
  .key { color: var(--muted); font-size: 12px; }
  .sum { font-size: 13px; line-height: 1.3; overflow-wrap: anywhere; }
  .foot { display: flex; gap: 6px; flex-wrap: wrap; }
  .pick { width: 14px; height: 14px; margin: 0; flex: none; opacity: 0; cursor: pointer; accent-color: var(--accent); }
  .tile:hover .pick, .pick.show, .pick:focus-visible { opacity: 1; }
  .acc { font-size: 11px; border-radius: 6px; padding: 1px 6px; border: 1px solid var(--border); color: var(--muted); white-space: nowrap; }
  .epic { font-size: 11px; border-radius: 6px; padding: 1px 6px; background: #2a2147; color: #b9a2ff; }
  .empty { color: var(--muted); }
</style>
