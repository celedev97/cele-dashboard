<script lang="ts">
  import type { TogglProject } from '@shared/types'
  import { readableOn } from '../lib/format'

  /** Select con ricerca: filtro locale sui progetti gia' caricati, nessuna chiamata API. */
  let { projects, value = $bindable(), none = 'Nessun progetto', unknown = null }: {
    projects: TogglProject[]; value: string; none?: string; unknown?: { value: string; label: string } | null
  } = $props()

  interface Opt { value: string; label: string; color: string | null }
  let open = $state(false)
  let query = $state('')
  let active = $state(0)
  let inputEl = $state<HTMLInputElement | null>(null)
  let listEl = $state<HTMLElement | null>(null)

  const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const all = $derived<Opt[]>([
    { value: '', label: none, color: null },
    ...(unknown ? [{ value: unknown.value, label: unknown.label, color: null }] : []),
    ...projects.map((p) => ({ value: String(p.id), label: p.name, color: p.color }))
  ])
  const options = $derived.by(() => {
    const q = norm(query.trim())
    if (!q) return all
    // ogni parola della ricerca deve comparire nel nome
    const words = q.split(/\s+/)
    return all.filter((o) => o.value !== '' && words.every((w) => norm(o.label).includes(w)))
  })
  const selected = $derived(all.find((o) => o.value === value) ?? all[0])

  function show(): void {
    query = ''
    active = Math.max(0, options.findIndex((o) => o.value === value))
    open = true
  }
  function pick(o: Opt): void {
    value = o.value
    open = false
    query = ''
    inputEl?.blur()
  }
  function keydown(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return show()
      if (options.length) active = (active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
      listEl?.children[active]?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter') {
      if (open) { e.preventDefault(); if (options[active]) pick(options[active]) }
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation() // chiude solo la tendina, non il modale
      open = false
      query = ''
    }
  }
</script>

<div class="ps">
  <input
    bind:this={inputEl}
    role="combobox"
    aria-expanded={open}
    aria-controls="ps-list"
    autocomplete="off"
    placeholder={open ? 'Cerca un progetto...' : ''}
    value={open ? query : selected.label}
    style={!open && selected.color ? `background:${selected.color};color:${readableOn(selected.color)};border-color:${selected.color}` : ''}
    onfocus={show}
    onblur={() => { open = false; query = '' }}
    oninput={(e) => { query = e.currentTarget.value; active = 0; open = true }}
    onkeydown={keydown}
  />
  <span class="chev" aria-hidden="true">▾</span>
  {#if open}
    <ul id="ps-list" role="listbox" bind:this={listEl}>
      {#each options as o, i (o.value)}
        <!-- mousedown: evita che l'input perda il focus prima della selezione -->
        <li role="option" aria-selected={o.value === value} class:act={i === active} class:cur={o.value === value}
          style={o.color ? `background:${o.color};color:${readableOn(o.color)}` : ''}
          onmousedown={(e) => { e.preventDefault(); pick(o) }} onmouseenter={() => (active = i)}>{o.label}</li>
      {:else}
        <li class="none">Nessun progetto corrisponde a "{query}"</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .ps { position: relative; margin-top: 4px; }
  input { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 28px 6px 8px; font: inherit; cursor: pointer; }
  .chev { position: absolute; right: 9px; top: 7px; pointer-events: none; font-size: 12px; opacity: .7; }
  ul { position: absolute; z-index: 20; left: 0; right: 0; top: calc(100% + 4px); margin: 0; padding: 4px; list-style: none; max-height: 240px; overflow: auto; background: var(--panel); border: 1px solid var(--border-strong, #3a4152); border-radius: 8px; box-shadow: 0 8px 24px rgba(0, 0, 0, .45); }
  li { padding: 5px 8px; border-radius: 5px; margin-bottom: 2px; cursor: pointer; border: 2px solid transparent; }
  li.act { border-color: var(--text); }
  li.cur::after { content: ' ✓'; }
  li.none { color: var(--muted); cursor: default; border: 0; }
</style>
