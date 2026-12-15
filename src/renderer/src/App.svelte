<script lang="ts">
  import Sidebar from './components/Sidebar.svelte'
  import Dashboard from './components/Dashboard.svelte'
  import SettingsView from './components/SettingsView.svelte'
  import TitleBar from './components/TitleBar.svelte'
  import Tooltip from './components/Tooltip.svelte'
  import DashboardModal from './components/DashboardModal.svelte'
  import { layout } from './lib/layout.svelte'
  import Modal from './components/Modal.svelte'
  import { guard } from './lib/guard.svelte'
  import { refreshOnFocus, loadMissing } from './lib/store.svelte'
  import { views } from './lib/views.svelte'
  import { accounts } from './lib/accounts.svelte'
  import { update } from './lib/update.svelte'
  import UpdateModal from './components/UpdateModal.svelte'

  // le impostazioni dicono quali card/moduli servono; i dati si caricano al primo bisogno (avvio, card aggiunta, modulo riacceso)
  $effect(() => { views.load(); void accounts.load(); return refreshOnFocus() })
  $effect(() => { loadMissing() })
  // controllo aggiornamenti una volta, appena le impostazioni sono caricate
  let checkedUpdates = false
  $effect(() => { if (views.settings && !checkedUpdates) { checkedUpdates = true; update.checkOnStart() } })
  let page = $state<'dashboard' | 'settings'>('dashboard')
  // uscendo dalle impostazioni con modifiche non salvate si chiede conferma
  let pending = $state<(() => void) | null>(null)
  function nav(go: () => void): void {
    if (page === 'settings' && guard.dirty) pending = go
    else go()
  }
  function leave(): void {
    const go = pending
    pending = null
    guard.dirty = false
    go?.()
  }
  async function saveAndLeave(): Promise<void> {
    if (guard.save && (await guard.save())) leave()
    else pending = null // salvataggio fallito: resta nelle impostazioni, l'errore e' mostrato li'
  }
</script>

<TitleBar />
<Tooltip />
<div class="shell">
  <Sidebar {page} onpage={(p) => (page = p)} {nav} />
  <div class="content">
    {#if page === 'settings'}
      <SettingsView onclose={() => nav(() => (page = 'dashboard'))} />
    {:else}
      <Dashboard />
    {/if}
  </div>
</div>

<UpdateModal />

{#if layout.dialog}<DashboardModal id={layout.dialog} onclose={() => (layout.dialog = null)} />{/if}

{#if pending}
  <Modal title="Modifiche non salvate" onclose={() => (pending = null)}>
    <p class="warn">Hai modificato le impostazioni senza salvare. Se esci ora le perdi.</p>
    <div class="btns">
      <button class="primary" onclick={() => (pending = null)}>Resta qui</button>
      <button onclick={saveAndLeave}>Salva ed esci</button>
      <button class="danger" onclick={leave}>Esci senza salvare</button>
    </div>
  </Modal>
{/if}

<style>
  .warn { margin: 0 0 14px; }
  .btns { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
  .primary { border-color: var(--accent); }
  .danger { border-color: var(--bad); color: var(--bad); }
  .shell { display: flex; height: calc(100vh - 36px); }
  .content { flex: 1; min-width: 0; overflow: auto; }
</style>
