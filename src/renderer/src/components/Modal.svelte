<script lang="ts">
  import type { Snippet } from 'svelte'
  let { title, onclose, children, wide = false, actions }: { title: string; onclose: () => void; children: Snippet; wide?: boolean; actions?: Snippet } = $props()
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose() }} />

<div class="back" role="presentation" onmousedown={(e) => { if (e.target === e.currentTarget) onclose() }}>
  <div class="box" class:wide role="dialog" aria-modal="true" aria-label={title}>
    <header><h2>{title}</h2><span class="acts">{#if actions}{@render actions()}{/if}<button class="icon" onclick={onclose} aria-label="Chiudi">✕</button></span></header>
    {@render children()}
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; background: rgba(0, 0, 0, .55); display: flex; align-items: center; justify-content: center; z-index: 50; }
  .box { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 16px; width: min(520px, 92vw); max-height: 90vh; overflow: auto; }
  .box.wide { width: min(760px, 94vw); }
  header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  .acts { display: flex; gap: 6px; align-items: center; }
  h2 { margin: 0; font-size: 15px; }
  .icon { width: 26px; height: 26px; padding: 0; border-radius: 50%; }
</style>
