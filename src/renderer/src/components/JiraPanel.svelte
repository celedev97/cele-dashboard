<script lang="ts">
  import { jira as s } from '../lib/store.svelte'
  import { views, filterByView, baseIssues } from '../lib/views.svelte'
  import { statusColors } from '../lib/badge'
  import Panel from './Panel.svelte'
  import ClaudeIcon from './ClaudeIcon.svelte'

  function dragStart(e: DragEvent, key: string, summary: string): void {
    e.dataTransfer?.setData('application/x-jira', JSON.stringify({ key, summary }))
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
  }

  let claudeError = $state<string | null>(null)
  async function openClaude(key: string, summary: string): Promise<void> {
    const res = await window.api.openInClaude({ key, summary })
    claudeError = res.ok ? null : res.error
  }

  // chip: stati presenti nei progetti della vista (con le esclusioni correnti applicate sopra)
  const chips = $derived.by(() => {
    const v = views.active
    const base = v ? baseIssues(s.data ?? [], v) : (s.data ?? [])
    const counts = new Map<string, { n: number; cat: string }>()
    for (const i of base) counts.set(i.status, { n: (counts.get(i.status)?.n ?? 0) + 1, cat: i.statusCategory })
    return [...counts].sort((a, b) => a[0].localeCompare(b[0]))
  })
  const hidden = $derived(views.hidden(s.data ?? []))
  const visible = $derived(views.active ? filterByView(s.data ?? [], views.active, hidden) : (s.data ?? []))
</script>

<Panel title="Jira{views.active ? ` · ${views.active.name}` : ''}{views.active?.changedThisWeek ? ' · stato cambiato questa settimana' : ''}{s.data ? ` (${visible.length}/${s.data.length})` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if chips.length}
    <div class="filters" title="Clic su uno stato per escluderlo o includerlo">
      {#each chips as [status, c] (status)}
        {@const col = statusColors(status, c.cat)}
        {@const off = hidden.has(status.toLowerCase())}
        <button class="chip" class:off style={off ? '' : `background:${col.bg};color:${col.fg};border-color:transparent`} onclick={() => views.toggleStatus(status, s.data ?? [])}>{status} <b>{c.n}</b></button>
      {/each}
      {#if views.overridden}<button class="link reset" onclick={() => views.resetOverride()}>ripristina vista</button>{/if}
    </div>
  {/if}
  {#if claudeError}<p class="err">{claudeError}</p>{/if}
  <ul>
    {#each visible as i (i.key)}
      {@const col = statusColors(i.status, i.statusCategory)}
      <li draggable="true" ondragstart={(e) => dragStart(e, i.key, i.summary)} title="Trascina su Toggl per creare una entry">
        <button class="claude" title="Apri in Claude" aria-label="Apri {i.key} in Claude" onclick={() => openClaude(i.key, i.summary)}><ClaudeIcon /></button>
        <button class="link key" onclick={() => window.api.openExternal(i.url)}>{i.key}</button>
        <span class="sum">{i.summary}</span>
        <span class="badge" style="background:{col.bg};color:{col.fg}">{i.status}</span>
      </li>
    {:else}
      <li class="empty">Nessuna issue con questi filtri</li>
    {/each}
  </ul>
</Panel>

<style>
  .filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; align-items: center; }
  .chip { border-radius: 999px; font-size: 12px; padding: 1px 10px; }
  .chip b { font-weight: 500; opacity: .7; margin-left: 2px; }
  .chip.off { color: var(--muted); text-decoration: line-through; background: none; }
  .reset { font-size: 12px; }
  .err { color: var(--bad); font-size: 13px; margin: 0 0 8px; }
  ul { list-style: none; margin: 0; padding: 0; overflow: auto; }
  li { cursor: grab; display: flex; gap: 8px; align-items: center; padding: 7px 2px; border-top: 1px solid var(--border); }
  .empty { color: var(--muted); }
  .claude { padding: 2px 5px; color: #d97757; line-height: 0; }
  .key { width: 76px; color: var(--muted); font-size: 12px; flex: none; }
  .sum { flex: 1; min-width: 0; }
  .badge { font-size: 11px; border-radius: 6px; padding: 1px 7px; white-space: nowrap; }
</style>
