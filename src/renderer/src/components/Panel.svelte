<script lang="ts">
  import type { Snippet } from 'svelte'
  let { title, loading, error, onrefresh, children }: {
    title: string; loading: boolean; error: string | null; onrefresh: () => void; children: Snippet
  } = $props()
</script>

<section>
  <header>
    <h2>{title}</h2>
    <button class="icon" class:spin={loading} onclick={onrefresh} disabled={loading} title="Aggiorna {title}" aria-label="Aggiorna {title}">↻</button>
  </header>
  {#if error}<p class="error">{error}</p>{/if}
  {@render children()}
</section>

<style>
  section { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 14px; display: flex; flex-direction: column; min-height: 0; }
  header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
  h2 { margin: 0; font-size: 15px; }
  .error { color: var(--bad); margin: 0 0 8px; font-size: 13px; }
  .icon { width: 26px; height: 26px; padding: 0; font-size: 16px; line-height: 1; border-radius: 50%; }
  .spin { animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
