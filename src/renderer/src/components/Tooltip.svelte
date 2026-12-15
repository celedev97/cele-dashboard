<script lang="ts">
  /**
   * Tooltip globale al posto di quello nativo: intercetta qualunque elemento con `title`
   * (lo sposta in data-tip per non far comparire quello del browser) e lo mostra stilizzato.
   */
  let text = $state('')
  let pos = $state({ x: 0, y: 0, above: false })
  let shown = $state(false)
  let box = $state<HTMLElement | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  let current: HTMLElement | null = null

  function hide(): void {
    clearTimeout(timer)
    shown = false
    current = null
  }

  function over(e: MouseEvent): void {
    const el = (e.target as Element | null)?.closest<HTMLElement>('[title],[data-tip]') ?? null
    if (el === current) return
    hide()
    if (!el) return
    const t = el.getAttribute('title')
    if (t) { el.dataset.tip = t; el.removeAttribute('title') }
    const tip = el.dataset.tip?.trim()
    if (!tip) return
    current = el
    timer = setTimeout(() => {
      text = tip
      shown = true
      // la misura reale arriva dopo il render: posiziona al frame successivo
      requestAnimationFrame(() => place(el))
    }, 350)
  }

  function place(el: HTMLElement): void {
    if (!box || !el.isConnected) return hide()
    const r = el.getBoundingClientRect()
    const w = box.offsetWidth
    const h = box.offsetHeight
    const above = r.bottom + h + 12 > window.innerHeight
    const x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8)
    pos = { x, y: above ? r.top - h - 8 : r.bottom + 8, above }
    // freccia sotto/sopra al centro dell'elemento
    box.style.setProperty('--arrow', `${Math.min(Math.max(12, r.left + r.width / 2 - x), w - 12)}px`)
  }
</script>

<svelte:window onmouseover={over} onmousedown={hide} onkeydown={hide} onscroll={hide} onblur={hide} />
<svelte:document onmouseleave={hide} />

<div class="tip" class:shown class:above={pos.above} bind:this={box} style="left:{pos.x}px; top:{pos.y}px" role="tooltip">{text}</div>

<style>
  .tip {
    position: fixed; z-index: 1000; max-width: 320px; pointer-events: none;
    background: #232834; color: var(--text); border: 1px solid #3a4152; border-radius: 8px;
    padding: 5px 9px; font-size: 12px; line-height: 1.35; white-space: pre-line; overflow-wrap: anywhere;
    box-shadow: 0 6px 20px rgba(0, 0, 0, .5);
    opacity: 0; transform: translateY(2px); transition: opacity .12s, transform .12s;
  }
  .tip.shown { opacity: 1; transform: none; }
  .tip::before { content: ''; position: absolute; left: var(--arrow, 50%); top: -5px; width: 8px; height: 8px; margin-left: -4px; background: #232834; border-left: 1px solid #3a4152; border-top: 1px solid #3a4152; transform: rotate(45deg); }
  .tip.above::before { top: auto; bottom: -5px; transform: rotate(225deg); }
</style>
