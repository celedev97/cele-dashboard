<script lang="ts">
  import Sidebar from './components/Sidebar.svelte'
  import TogglBar from './components/TogglBar.svelte'
  import JiraPanel from './components/JiraPanel.svelte'
  import PrPanel from './components/PrPanel.svelte'
  import SettingsView from './components/SettingsView.svelte'
  import { refreshAll, refreshOnFocus } from './lib/store.svelte'
  import { views } from './lib/views.svelte'

  $effect(() => { views.load(); refreshAll(); return refreshOnFocus() })
  let page = $state<'dashboard' | 'settings'>('dashboard')
</script>

<div class="shell">
  <Sidebar {page} onpage={(p) => (page = p)} />
  <div class="content">
    {#if page === 'settings'}
      <SettingsView onclose={() => (page = 'dashboard')} />
    {:else}
      <div class="dash">
        <TogglBar />
        <div class="cols">
          <JiraPanel />
          <PrPanel />
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .shell { display: flex; height: 100vh; }
  .content { flex: 1; min-width: 0; overflow: auto; }
  .dash { display: flex; flex-direction: column; gap: 12px; padding: 14px; min-height: 100%; }
  .cols { display: grid; grid-template-columns: 1.5fr 1fr; gap: 12px; align-items: start; }
</style>
