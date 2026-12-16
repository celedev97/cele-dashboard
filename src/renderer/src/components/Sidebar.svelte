<script lang="ts">
  import { refreshAll, anyLoading } from '../lib/store.svelte'
  import { layout } from '../lib/layout.svelte'
  import { update } from '../lib/update.svelte'
  let { page, onpage, nav }: { page: 'dashboard' | 'settings'; onpage: (p: 'dashboard' | 'settings') => void; nav: (go: () => void) => void } = $props()

  let collapsed = $state(localStorage.getItem('sidebar.collapsed') === '1')
  $effect(() => { localStorage.setItem('sidebar.collapsed', collapsed ? '1' : '0') })
</script>

<nav class:collapsed>
  <div class="dashes">
    {#each layout.dashboards as d (d.id)}
      <button class="item" class:on={page === 'dashboard' && layout.active?.id === d.id} title={d.name} onclick={() => nav(() => { layout.activate(d.id); onpage('dashboard') })}>
        <span class="ic">{d.icon || '▦'}</span>{#if !collapsed}<span class="t">{d.name}</span>{/if}
      </button>
    {/each}
    <button class="item add" title="Nuova dashboard" onclick={() => (layout.dialog = 'new')}>
      <span class="ic">+</span>{#if !collapsed}<span class="t">Nuova dashboard</span>{/if}
    </button>
  </div>
  <div class="grow"></div>
  <button class="item" onclick={refreshAll} disabled={anyLoading()} title="Aggiorna tutto">
    <span class="ic" class:spin={anyLoading()}>↻</span>{#if !collapsed}<span class="t">{anyLoading() ? 'Aggiorno...' : 'Aggiorna tutto'}</span>{/if}
  </button>
  {#if page === 'dashboard'}
    <button class="item" class:on={layout.editing} title="Modifica layout" onclick={() => (layout.editing = !layout.editing)}>
      <span class="ic">✎</span>{#if !collapsed}<span class="t">Modifica layout</span>{/if}
    </button>
  {/if}
  <button class="item" class:on={page === 'settings'} title="Impostazioni" onclick={() => nav(() => onpage('settings'))}>
    <span class="ic">⚙</span>{#if !collapsed}<span class="t">Impostazioni</span>{/if}
  </button>
  <button class="item" title={collapsed ? 'Espandi la sidebar' : 'Comprimi la sidebar'} aria-label={collapsed ? 'Espandi la sidebar' : 'Comprimi la sidebar'} onclick={() => (collapsed = !collapsed)}>
    <span class="ic">{collapsed ? '»' : '«'}</span>{#if !collapsed}<span class="t">Comprimi</span>{/if}
  </button>
  {#if update.version}
    <span class="ver" title={update.version === 'dev' ? 'Build di sviluppo' : `Cele Dashboard ${update.version}`}>{update.version === 'dev' ? 'dev' : collapsed ? update.version.split('.').slice(0, 2).join('.') : `v${update.version}`}</span>
  {/if}
</nav>

<style>
  nav { width: 190px; background: #101217; border-right: 1px solid var(--border); padding: 12px 8px; display: flex; flex-direction: column; gap: 2px; height: 100%; flex: none; transition: width .15s; overflow: hidden; }
  nav.collapsed { width: 52px; }
  .item { position: relative; display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; border: 0; background: none; border-radius: 8px; padding: 7px 8px; color: var(--muted); white-space: nowrap; }
  .item:hover { background: #1a1d25; color: var(--text); }
  .item.on { background: #262b37; color: var(--text); }
  .ic { width: 20px; flex: none; text-align: center; font-size: 15px; }
  .t { overflow: hidden; text-overflow: ellipsis; }
  .grow { flex: 1; }
  .ver { color: var(--muted); font-size: 11px; padding: 4px 8px; opacity: .7; white-space: nowrap; }
  .dashes { display: flex; flex-direction: column; gap: 2px; overflow-y: auto; min-height: 0; }
  .add { opacity: .7; }
  .spin { display: inline-block; animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
