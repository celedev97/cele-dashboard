<script lang="ts">
  let { options, selected = $bindable(), placeholder = 'Aggiungi...', allowCustom = true }: { options: string[]; selected: string[]; placeholder?: string; allowCustom?: boolean } = $props()
  let draft = $state('')

  const has = (v: string): boolean => selected.some((s) => s.toLowerCase() === v.toLowerCase())
  // opzioni note + valori gia' scelti ma non presenti nei dati
  const all = $derived([...options, ...selected.filter((s) => !options.some((o) => o.toLowerCase() === s.toLowerCase()))])

  function toggle(v: string): void {
    selected = has(v) ? selected.filter((s) => s.toLowerCase() !== v.toLowerCase()) : [...selected, v]
  }
  function add(): void {
    const v = draft.trim()
    if (v && !has(v)) selected = [...selected, v]
    draft = ''
  }
</script>

<div class="mp">
  {#each all as o (o)}
    <button type="button" class="opt" class:on={has(o)} onclick={() => toggle(o)} aria-pressed={has(o)}>{has(o) ? '✓ ' : ''}{o}</button>
  {/each}
  {#if allowCustom}<input bind:value={draft} {placeholder} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} onblur={add} />{/if}
</div>

<style>
  .mp { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .opt { border-radius: 999px; font-size: 12px; padding: 2px 10px; color: var(--muted); }
  .opt.on { color: var(--text); border-color: var(--accent); background: #1f2a3f; }
  input { width: 130px; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 999px; padding: 2px 10px; font: inherit; font-size: 12px; }
</style>
