<script lang="ts">
  import { layout } from '../lib/layout.svelte'
  import Modal from './Modal.svelte'
  let { id, onclose }: { id: string; onclose: () => void } = $props()

  const existing = $derived(id === 'new' ? null : layout.dashboards.find((d) => d.id === id) ?? null)
  // svelte-ignore state_referenced_locally
  let name = $state(layout.dashboards.find((d) => d.id === id)?.name ?? '')
  // svelte-ignore state_referenced_locally
  let icon = $state(layout.dashboards.find((d) => d.id === id)?.icon ?? '')
  let confirmDelete = $state(false)
  const SUGGEST = ['▦', '🏠', '💼', '🛠', '🐛', '📋', '🔎', '⏱', '🚀', '⭐', '📅', '🧪']
  const last = $derived(layout.dashboards.length < 2)
  const idx = $derived(existing ? layout.dashboards.indexOf(existing) : -1)

  function save(): void {
    const i = Array.from(icon.trim()).slice(0, 2).join('')
    if (existing) layout.updateDashboard(existing.id, name, i)
    else layout.addDashboard(name, i)
    onclose()
  }
  function remove(): void {
    if (!existing) return
    layout.removeDashboard(existing.id)
    onclose()
  }
</script>

<Modal title={existing ? 'Dashboard' : 'Nuova dashboard'} {onclose}>
  <form onsubmit={(e) => { e.preventDefault(); save() }}>
    <label class="f"><span>Nome</span><input bind:value={name} maxlength="40" placeholder="Dashboard" /></label>
    <div class="f">
      <span>Icona (emoji, vuota = ▦)</span>
      <input bind:value={icon} maxlength="4" style="max-width:90px" />
      <div class="sug">{#each SUGGEST as e}<button type="button" class:on={icon === e} onclick={() => (icon = e)}>{e}</button>{/each}</div>
    </div>
    {#if existing}
      <div class="f">
        <span>Ordine nella sidebar</span>
        <div class="row">
          <button type="button" disabled={idx <= 0} onclick={() => layout.moveDashboard(existing.id, -1)}>Su</button>
          <button type="button" disabled={idx >= layout.dashboards.length - 1} onclick={() => layout.moveDashboard(existing.id, 1)}>Giu'</button>
        </div>
      </div>
      <div class="f">
        {#if last}
          <span class="hint">E' l'unica dashboard: non si puo' eliminare.</span>
        {:else if !confirmDelete}
          <button type="button" class="danger" onclick={() => (confirmDelete = true)}>Elimina dashboard...</button>
        {:else}
          <span class="hint">Elimina "{existing.name}" e le sue {layout.cards.filter((c) => JSON.stringify(existing.layout).includes(`"${c.id}"`)).length} card (con le loro opzioni). Non si puo' annullare.</span>
          <div class="row"><button type="button" onclick={() => (confirmDelete = false)}>Annulla</button><button type="button" class="danger" onclick={remove}>Elimina davvero</button></div>
        {/if}
      </div>
    {/if}
    <div class="btns">
      <button type="button" onclick={onclose}>Annulla</button>
      <button type="submit" class="primary">{existing ? 'Salva' : 'Crea'}</button>
    </div>
  </form>
</Modal>

<style>
  form { min-width: 340px; }
  .f { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; font-size: 13px; color: var(--muted); }
  input { background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  .sug { display: flex; flex-wrap: wrap; gap: 4px; }
  .sug button { padding: 2px 8px; }
  .sug button.on { border-color: var(--accent); }
  .row, .btns { display: flex; gap: 8px; }
  .btns { justify-content: flex-end; }
  .hint { color: var(--muted); }
  .primary { border-color: var(--accent); }
  .danger { border-color: var(--bad); color: var(--bad); }
</style>
