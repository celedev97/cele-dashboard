<script lang="ts">
  import { jira, refreshAll, anyLoading } from '../lib/store.svelte'
  import { views, filterByView } from '../lib/views.svelte'
  let { page, onpage }: { page: 'dashboard' | 'settings'; onpage: (p: 'dashboard' | 'settings') => void } = $props()
</script>

<nav>
  <h1>Cele Work</h1>
  <div class="label">Viste Jira</div>
  {#each views.list as v (v.id)}
    <button class="item" class:on={page === 'dashboard' && views.active?.id === v.id} onclick={() => { views.select(v.id); onpage('dashboard') }}>
      <span>{v.name}</span>
      <span class="n">{jira.data ? filterByView(jira.data, v).length : ''}</span>
    </button>
  {/each}
  <div class="grow"></div>
  <button class="item" onclick={refreshAll} disabled={anyLoading()}>
    <span class:spin={anyLoading()}>↻</span><span>{anyLoading() ? 'Aggiorno...' : 'Aggiorna tutto'}</span>
  </button>
  <button class="item" class:on={page === 'settings'} onclick={() => onpage('settings')}><span>⚙</span><span>Impostazioni</span></button>
</nav>

<style>
  nav { width: 190px; background: #101217; border-right: 1px solid var(--border); padding: 12px 8px; display: flex; flex-direction: column; gap: 2px; height: 100vh; flex: none; }
  h1 { font-size: 15px; margin: 2px 8px 14px; font-weight: 600; }
  .label { font-size: 11px; color: var(--muted); letter-spacing: .05em; text-transform: uppercase; padding: 0 8px 4px; }
  .item { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; border: 0; background: none; border-radius: 8px; padding: 7px 8px; color: var(--muted); }
  .item:hover { background: #1a1d25; color: var(--text); }
  .item.on { background: #262b37; color: var(--text); }
  .n { margin-left: auto; font-size: 12px; }
  .grow { flex: 1; }
  .spin { display: inline-block; animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
