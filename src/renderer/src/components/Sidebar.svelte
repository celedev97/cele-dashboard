<script lang="ts">
  import { jira, refreshAll, anyLoading } from '../lib/store.svelte'
  import { views, filterByView } from '../lib/views.svelte'
  import { layout } from '../lib/layout.svelte'
  let { page, onpage, nav }: { page: 'dashboard' | 'settings'; onpage: (p: 'dashboard' | 'settings') => void; nav: (go: () => void) => void } = $props()

  let collapsed = $state(localStorage.getItem('sidebar.collapsed') === '1')
  $effect(() => { localStorage.setItem('sidebar.collapsed', collapsed ? '1' : '0') })
  /** Senza icona scelta: iniziale del nome, cosi' da collassata la vista si riconosce comunque. */
  const iconOf = (v: { icon: string; name: string }): string => v.icon || (Array.from(v.name.trim())[0] ?? '?').toUpperCase()
</script>

<nav class:collapsed>
  {#if !collapsed}<div class="label">Viste Jira</div>{/if}
  {#each views.list as v (v.id)}
    {@const n = jira.data ? filterByView(jira.data, v).length : ''}
    <button class="item" class:on={page === 'dashboard' && views.active?.id === v.id} title={collapsed ? `${v.name} (${n})` : v.name}
      onclick={() => nav(() => { views.select(v.id); onpage('dashboard') })}>
      <span class="ic">{iconOf(v)}</span>
      {#if !collapsed}<span class="t">{v.name}</span>{/if}
      <span class="n">{n}</span>
    </button>
  {/each}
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
</nav>

<style>
  nav { width: 190px; background: #101217; border-right: 1px solid var(--border); padding: 12px 8px; display: flex; flex-direction: column; gap: 2px; height: 100%; flex: none; transition: width .15s; overflow: hidden; }
  nav.collapsed { width: 52px; }
  .label { font-size: 11px; color: var(--muted); letter-spacing: .05em; text-transform: uppercase; padding: 0 8px 4px; white-space: nowrap; }
  .item { position: relative; display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; border: 0; background: none; border-radius: 8px; padding: 7px 8px; color: var(--muted); white-space: nowrap; }
  .item:hover { background: #1a1d25; color: var(--text); }
  .item.on { background: #262b37; color: var(--text); }
  .ic { width: 20px; flex: none; text-align: center; font-size: 15px; }
  .t { overflow: hidden; text-overflow: ellipsis; }
  .n { margin-left: auto; font-size: 12px; }
  .collapsed .n { position: absolute; top: 1px; right: 2px; margin: 0; font-size: 10px; background: #262b37; color: var(--text); border-radius: 8px; padding: 0 4px; line-height: 14px; }
  .grow { flex: 1; }
  .spin { display: inline-block; animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
