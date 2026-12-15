<script lang="ts">
  import type { CardId } from '@shared/types'
  import { layout, type Dest } from '../lib/layout.svelte'
  import TogglBar from './TogglBar.svelte'
  import JiraPanel from './JiraPanel.svelte'
  import PrMinePanel from './PrMinePanel.svelte'
  import PrReviewPanel from './PrReviewPanel.svelte'

  const CARDS = { jira: JiraPanel, prMine: PrMinePanel, prReview: PrReviewPanel }
  const NAMES: Record<CardId, string> = { jira: 'Jira', prMine: 'Mie PR', prReview: 'Review richieste' }

  let dragging = $state<CardId | null>(null)
  let over = $state('') // chiave della zona di rilascio evidenziata

  function onover(e: DragEvent, key: string): void {
    if (!dragging) return
    e.preventDefault()
    e.stopPropagation()
    over = key
  }
  function drop(e: DragEvent, dest: Dest): void {
    if (!dragging) return
    e.preventDefault()
    e.stopPropagation()
    const id = dragging
    dragging = null
    over = ''
    if (!(dest.kind !== 'colEnd' && dest.kind !== 'gap' && dest.target === id)) layout.move(id, dest)
  }
  function cardDest(e: DragEvent, target: CardId): Dest {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    return { kind: e.clientY < r.top + r.height / 2 ? 'before' : 'after', target }
  }
  const segs = $derived(layout.segments)
</script>

<div class="dash">
  <TogglBar />

  {#if layout.editing}
    <div class="editbar">
      <span>✎ Modifica layout: trascina le card per spostarle, <b>⤢</b> per la larghezza intera. Si salva da solo.</span>
      <span class="grow"></span>
      <button onclick={() => layout.reset()}>Ripristina</button>
      <button class="primary" onclick={() => (layout.editing = false)}>Fine</button>
    </div>
  {/if}

  <div class="flow">
    {#snippet gap(index: number)}
      {#if layout.editing}
        <div class="gap" class:hot={over === `gap${index}`} role="presentation"
          ondragover={(e) => onover(e, `gap${index}`)} ondrop={(e) => drop(e, { kind: 'gap', index })}>
          {#if dragging}<span>a tutta larghezza qui</span>{/if}
        </div>
      {/if}
    {/snippet}

    {#snippet card(id: CardId)}
      {@const C = CARDS[id]}
      <div class="card" class:edit={layout.editing} class:drag={dragging === id}
        class:before={over === `${id}:before`} class:after={over === `${id}:after`}
        role="presentation" draggable={layout.editing}
        ondragstart={(e) => { dragging = id; e.dataTransfer?.setData('text/plain', id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move' }}
        ondragend={() => { dragging = null; over = '' }}
        ondragover={(e) => { const d = cardDest(e, id); onover(e, `${id}:${d.kind}`) }}
        ondrop={(e) => drop(e, cardDest(e, id))}>
        {#if layout.editing}
          <div class="chrome">
            <span class="grip" aria-hidden="true">⠿</span><b>{NAMES[id]}</b>
            <span class="grow"></span>
            <button onclick={() => layout.toggle(id)} title="Alterna larghezza intera / colonna" aria-label="Alterna larghezza intera o colonna">⤢</button>
          </div>
        {/if}
        <div class="body" class:inert={layout.editing}><C /></div>
      </div>
    {/snippet}

    {@render gap(0)}
    {#each segs as seg, i (i)}
      {#if 'full' in seg}
        {@render card(seg.full)}
      {:else}
        {@const single = seg.cols[0].length === 0 || seg.cols[1].length === 0}
        <div class="cols" class:single>
          {#each [0, 1] as const as c (c)}
            {#if seg.cols[c].length || layout.editing}
              <div class="col" class:hot={over === `col${i}-${c}`} role="presentation"
                ondragover={(e) => onover(e, `col${i}-${c}`)} ondrop={(e) => drop(e, { kind: 'colEnd', seg: i, col: c })}>
                {#each seg.cols[c] as id (id)}{@render card(id)}{/each}
                {#if layout.editing && !seg.cols[c].length}<div class="empty">Trascina qui</div>{/if}
              </div>
            {/if}
          {/each}
        </div>
      {/if}
      {@render gap(i + 1)}
    {/each}
  </div>
</div>

<style>
  .dash { display: flex; flex-direction: column; gap: 12px; padding: 14px; min-height: 100%; }
  .flow { display: flex; flex-direction: column; gap: 12px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: start; }
  .cols.single { grid-template-columns: 1fr; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 40px; border-radius: 10px; }
  .editbar { display: flex; gap: 8px; align-items: center; background: #1e2433; border: 1px solid var(--accent); border-radius: 10px; padding: 8px 12px; font-size: 13px; }
  .primary { border-color: var(--accent); }
  .grow { flex: 1; }
  .card { position: relative; border-radius: 10px; }
  .card.edit { outline: 1px dashed var(--muted); outline-offset: 2px; cursor: grab; }
  .card.drag { opacity: .4; }
  .card.before::before, .card.after::after { content: ''; position: absolute; left: 0; right: 0; height: 4px; background: var(--accent); border-radius: 2px; z-index: 5; }
  .card.before::before { top: -8px; }
  .card.after::after { bottom: -8px; }
  .chrome { display: flex; align-items: center; gap: 8px; padding: 4px 8px; margin-bottom: 4px; background: #1e2433; border-radius: 8px; font-size: 12px; }
  .grip { color: var(--muted); }
  .chrome button { padding: 0 8px; }
  .body.inert { pointer-events: none; user-select: none; max-height: 320px; overflow: hidden; -webkit-mask-image: linear-gradient(#000 70%, transparent); mask-image: linear-gradient(#000 70%, transparent); }
  .gap { height: 14px; margin: -7px 0; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 11px; color: var(--accent); }
  .gap.hot { background: rgba(110, 168, 254, .2); border: 1px dashed var(--accent); height: 34px; margin: -7px 0; }
  .col.hot { background: rgba(110, 168, 254, .1); outline: 1px dashed var(--accent); }
  .empty { border: 1px dashed var(--border); border-radius: 10px; padding: 24px; text-align: center; color: var(--muted); font-size: 13px; }
</style>
