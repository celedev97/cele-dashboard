<script lang="ts">
  import type { TogglProject } from '@shared/types'
  import { readableOn } from '../lib/format'

  let { projects, value = $bindable(), none = 'Nessun progetto', unknown = null }: {
    projects: TogglProject[]; value: string; none?: string; unknown?: { value: string; label: string } | null
  } = $props()
  const selected = $derived(projects.find((p) => String(p.id) === value))
</script>

<select bind:value style={selected ? `background:${selected.color};color:${readableOn(selected.color)};border-color:${selected.color}` : ''}>
  <option value="" style="background:#14161b;color:#e6e8eb">{none}</option>
  {#if unknown}<option value={unknown.value} style="background:#14161b;color:#e6e8eb">{unknown.label}</option>{/if}
  {#each projects as p (p.id)}
    <option value={String(p.id)} style="background:{p.color};color:{readableOn(p.color)}">{p.name}</option>
  {/each}
</select>

<style>
  select { width: 100%; margin-top: 4px; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
</style>
