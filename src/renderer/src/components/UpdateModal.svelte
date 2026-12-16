<script lang="ts">
  import { update } from '../lib/update.svelte'
  import Modal from './Modal.svelte'
  const info = $derived(update.info)
</script>

{#if update.dialog && info?.available}
  <Modal title="Aggiornamento disponibile" onclose={() => { if (!update.installing) update.dialog = false }}>
    <p class="v">Cele Dashboard <b>{info.latest}</b> <span class="muted">(installata: {info.current})</span></p>
    {#if info.notes}<pre class="notes">{info.notes}</pre>{/if}
    {#if update.error}<p class="err">{update.error}</p>{/if}
    {#if update.installing}
      <div class="bar"><div style="width:{update.progress}%"></div></div>
      <p class="muted">{update.progress < 100 ? `Scarico... ${update.progress}%` : 'Installo: l\'app si riavvia da sola.'}</p>
    {:else}
      <div class="btns">
        <button class="link" onclick={() => window.api.openExternal(info.url)}>Pagina della release</button>
        <span class="grow"></span>
        <button onclick={() => update.skip()}>Salta questa versione</button>
        <button onclick={() => (update.dialog = false)}>Più tardi</button>
        {#if info.assetName}<button class="primary" onclick={() => update.install()}>Installa ora</button>{/if}
      </div>
    {/if}
  </Modal>
{/if}

<style>
  .v { margin: 0 0 8px; }
  .muted { color: var(--muted); font-size: 13px; }
  .notes { background: var(--bg); border: 1px solid var(--border); border-radius: 6px; padding: 8px; max-height: 220px; overflow: auto; white-space: pre-wrap; font: 12px/1.4 ui-monospace, Consolas, monospace; margin: 0 0 10px; }
  .err { color: var(--bad); font-size: 13px; }
  .bar { height: 8px; background: #232733; border-radius: 4px; overflow: hidden; margin: 6px 0; }
  .bar div { height: 100%; background: var(--accent); transition: width .2s; }
  .btns { display: flex; gap: 8px; align-items: center; }
  .grow { flex: 1; }
  .primary { border-color: var(--accent); }
</style>
