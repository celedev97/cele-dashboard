<script lang="ts">
  // Barra del titolo custom: i controlli finestra (minimizza/ingrandisci/chiudi) li disegna Electron in overlay a destra.
  import { lastUpdated } from '../lib/store.svelte'
  let big = $state(false)
  let now = $state(Date.now())
  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 30_000)
    return () => clearInterval(t)
  })
  const at = $derived(lastUpdated())
  const label = $derived.by(() => {
    if (!at) return ''
    const m = Math.max(0, Math.floor((now - at) / 60_000))
    return m < 1 ? 'aggiornato ora' : m < 60 ? `aggiornato ${m} min fa` : `aggiornato ${Math.floor(m / 60)} h fa`
  })
</script>

<svelte:window onkeydown={(e) => { if (big && e.key === 'Escape') big = false }} />

<div class="bar">
  <!-- no-drag: sulle zone drag il doppio click massimizzerebbe la finestra -->
  <img src="./icon.png" alt="" ondblclick={() => (big = true)} />
  <span>Cele Dashboard</span>
  {#if label}<span class="upd" title="Ultimo aggiornamento: {new Date(at).toLocaleTimeString('it-IT')}">{label}</span>{/if}
</div>

{#if big}
  <div class="back" role="presentation" onmousedown={() => (big = false)}>
    <div class="stage" role="dialog" aria-modal="true" aria-label="Il procione">
      <img src="./icon.png" alt="Il procione, stremato dal caffè" />
      <p>Caffè n. 7. Tutto sotto controllo.</p>
    </div>
  </div>
{/if}

<style>
  .bar { height: 36px; display: flex; align-items: center; gap: 8px; padding: 0 12px; background: #101217; border-bottom: 1px solid var(--border); -webkit-app-region: drag; user-select: none; flex: none; padding-right: calc(100vw - env(titlebar-area-width, 100vw) + 12px); }
  .bar img { width: 18px; height: 18px; -webkit-app-region: no-drag; }
  .upd { margin-left: auto; font-weight: 400; font-size: 11px; }
  span { font-size: 12px; font-weight: 600; color: var(--muted); }
  .back { position: fixed; inset: 0; z-index: 100; background: rgba(10, 12, 16, .88); display: flex; align-items: center; justify-content: center; animation: fade .15s; }
  .stage { text-align: center; animation: pop .35s cubic-bezier(.2, 1.6, .4, 1); }
  .stage img { width: min(70vmin, 480px); height: auto; display: block; margin: 0 auto; /* bordo bianco da adesivo: il tratto nero resta leggibile su sfondo scuro */ filter: drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff) drop-shadow(0 0 3px #fff) drop-shadow(0 8px 24px rgba(0, 0, 0, .6)); }
  p { margin: 14px 0 0; color: var(--muted); font-size: 14px; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes pop { from { transform: scale(.3) rotate(-8deg); opacity: 0; } }
</style>
