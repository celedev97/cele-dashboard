<script lang="ts">
  import type { CardId } from '@shared/types'
  import { MODULES } from '@shared/modules'
  import { layout, type Dest } from '../lib/layout.svelte'
  import { CARD_COMPONENTS } from '../modules/cards'
  import { cardEnabled, moduleEnabled, moduleName } from '../lib/modules.svelte'
  import { cardType } from '@shared/modules'
  import Modal from './Modal.svelte'
  import CardConfigModal from './CardConfigModal.svelte'

  let adding = $state(false)
  let configuring = $state<string | null>(null)

  let dragging = $state<CardId | null>(null)
  let over = $state('') // chiave della zona di rilascio evidenziata
  // durante il trascinamento le card si riducono all'intestazione: tutto sta in schermo e i bersagli sono vicini
  let compact = $state(false)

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
    compact = false
    over = ''
    if (!(dest.kind !== 'colEnd' && dest.kind !== 'gap' && dest.target === id)) layout.move(id, dest)
  }
  function cardDest(e: DragEvent, target: CardId): Dest {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    // fasce laterali (1/4 della larghezza, almeno 48px): nuova colonna accanto; altrimenti sopra/sotto nella stessa colonna
    const edge = Math.max(48, r.width / 4)
    if (e.clientX < r.left + edge) return { kind: 'left', target }
    if (e.clientX > r.right - edge) return { kind: 'right', target }
    return { kind: e.clientY < r.top + r.height / 2 ? 'before' : 'after', target }
  }
  const segs = $derived(layout.segments)
</script>

<div class="dash">
  {#if layout.editing}
    <div class="editbar">
      <span>✎ <b>{layout.active?.name}</b>: trascina le card per spostarle (ai lati di un'altra card per affiancarle, sopra/sotto per impilarle, tra le righe per una riga intera), <b>⤢</b> per la larghezza intera, <b>✕</b> per toglierle. Si salva da solo.</span>
      <span class="grow"></span>
      <button onclick={() => (layout.dialog = layout.active?.id ?? null)}>Dashboard...</button>
      <button onclick={() => (adding = true)}>+ Aggiungi card</button>
      <button onclick={() => layout.reset()}>Ripristina</button>
      <button class="primary" onclick={() => (layout.editing = false)}>Fine</button>
    </div>
  {/if}

  <div class="flow">
    {#snippet gap(index: number)}
      {#if layout.editing}
        <div class="gap" class:live={dragging} class:hot={over === `gap${index}`} role="presentation"
          ondragover={(e) => onover(e, `gap${index}`)} ondrop={(e) => drop(e, { kind: 'gap', index })}>
          {#if dragging}<span>a tutta larghezza qui</span>{/if}
        </div>
      {/if}
    {/snippet}

    {#snippet card(id: CardId)}
      {@const C = CARD_COMPONENTS[layout.card(id)?.type ?? '']}
      <div class="card" class:edit={layout.editing} class:drag={dragging === id}
        class:before={over === `${id}:before`} class:after={over === `${id}:after`} class:left={over === `${id}:left`} class:right={over === `${id}:right`}
        role="presentation" draggable={layout.editing}
        ondragstart={(e) => { if (!layout.editing || e.target !== e.currentTarget) return; dragging = id; e.dataTransfer?.setData('text/plain', id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; setTimeout(() => (compact = dragging !== null), 0) }}
        ondragend={() => { dragging = null; compact = false; over = '' }}
        ondragover={(e) => { const d = cardDest(e, id); onover(e, `${id}:${d.kind}`) }}
        ondrop={(e) => drop(e, cardDest(e, id))}>
        {#if layout.editing}
          <div class="chrome">
            <span class="grip" aria-hidden="true">⠿</span><b>{layout.title(id)}</b>
            <span class="grow"></span>
            {#if cardType(layout.card(id)?.type ?? '')?.configFields?.length}<button onclick={() => (configuring = id)} title="Opzioni della card" aria-label="Opzioni di {layout.title(id)}">⚙</button>{/if}
            <button onclick={() => layout.toggle(id)} title="Alterna larghezza intera / colonna" aria-label="Alterna larghezza intera o colonna">⤢</button>
            <button class="rm" onclick={() => layout.remove(id)} title="Rimuovi dalla dashboard" aria-label="Rimuovi {layout.title(id)} dalla dashboard">✕</button>
          </div>
        {/if}
        <div class="body" class:inert={layout.editing} class:folded={compact}>{#if !C}<p class="unknown">Card di tipo sconosciuto</p>{:else if cardEnabled(layout.card(id)?.type ?? '')}<C cardId={id} />{:else}<div class="off">Modulo {moduleName(layout.card(id)?.type ?? '')} disattivato: riattivalo in Impostazioni > Moduli.</div>{/if}</div>
      </div>
    {/snippet}

    {#if !segs.length}
      <div class="empty big">Nessuna card. {#if layout.editing}Usa "+ Aggiungi card".{:else}Attiva "Modifica layout" nella sidebar per aggiungerne.{/if}</div>
    {/if}
    {@render gap(0)}
    {#each segs as seg, i (i)}
      {#if 'full' in seg}
        {@render card(seg.full)}
      {:else}
        <div class="cols" class:stretch={i < segs.length - 1} style="grid-template-columns: repeat({seg.cols.length}, minmax(0, 1fr))">
          {#each seg.cols as col, c (col[0])}
            <div class="col" class:hot={over === `col${i}-${c}`} role="presentation"
              ondragover={(e) => onover(e, `col${i}-${c}`)} ondrop={(e) => drop(e, { kind: 'colEnd', seg: i, col: c })}>
              {#each col as id (id)}{@render card(id)}{/each}
            </div>
          {/each}
        </div>
      {/if}
      {@render gap(i + 1)}
    {/each}
  </div>
</div>

{#if configuring}<CardConfigModal cardId={configuring} onclose={() => (configuring = null)} />{/if}

{#if adding}
  <Modal title="Aggiungi card" onclose={() => (adding = false)}>
    <div class="catalog">
      {#each MODULES.filter((x) => moduleEnabled(x.id)) as m (m.id)}
        <div class="mod"><span>{m.icon}</span> {m.name}</div>
        {#each m.cards as t (t.type)}
          {@const n = layout.cards.filter((c) => c.type === t.type).length}
          <button class="opt" onclick={() => { layout.add(t.type); adding = false }}>
            <b>{t.name}</b>{#if n}<small>{n} gia' presente{n > 1 ? 'i' : ''}</small>{/if}
            <span>{t.description}</span>
          </button>
        {/each}
      {/each}
    </div>
  </Modal>
{/if}

<style>
  .catalog { display: flex; flex-direction: column; gap: 6px; min-width: 380px; max-width: 520px; }
  .mod { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); margin-top: 8px; }
  .opt { text-align: left; display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; }
  .opt span { color: var(--muted); font-size: 12px; }
  .opt small { color: var(--muted); font-weight: normal; margin-left: 8px; }
  .rm:hover { border-color: var(--bad); color: var(--bad); }
  .off { background: var(--panel); border: 1px dashed var(--border); border-radius: 10px; padding: 14px; color: var(--muted); font-size: 13px; }
  .unknown { color: var(--muted); padding: 12px; }
  .big { padding: 40px; }
  .dash { display: flex; flex-direction: column; gap: 12px; padding: 14px; min-height: 100%; }
  .flow { display: flex; flex-direction: column; gap: 12px; }
  .cols { display: grid; gap: 12px; align-items: start; }
  /* con altre card sotto, le due colonne arrivano alla stessa altezza: l'ultima card di ogni colonna si allunga */
  .cols.stretch { align-items: stretch; }
  .cols.stretch .col > :global(.card:last-child) { flex: 1; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 40px; border-radius: 10px; }
  .editbar { display: flex; gap: 8px; align-items: center; background: #1e2433; border: 1px solid var(--accent); border-radius: 10px; padding: 8px 12px; font-size: 13px; }
  .primary { border-color: var(--accent); }
  .grow { flex: 1; }
  .card { position: relative; border-radius: 10px; display: flex; flex-direction: column; }
  .body { flex: 1; display: flex; flex-direction: column; min-height: 0; }
  .body > :global(section) { flex: 1; }
  .card.edit { outline: 1px dashed var(--muted); outline-offset: 2px; cursor: grab; }
  .card.drag { opacity: .4; }
  .card.before::before, .card.after::after { content: ''; position: absolute; left: 0; right: 0; height: 4px; background: var(--accent); border-radius: 2px; z-index: 5; }
  .card.left::before, .card.right::after { content: ''; position: absolute; top: 0; bottom: 0; width: 4px; background: var(--accent); border-radius: 2px; z-index: 5; }
  .card.left::before { left: -8px; }
  .card.right::after { right: -8px; }
  .card.before::before { top: -8px; }
  .card.after::after { bottom: -8px; }
  .chrome { display: flex; align-items: center; gap: 8px; padding: 4px 8px; margin-bottom: 4px; background: #1e2433; border-radius: 8px; font-size: 12px; }
  .grip { color: var(--muted); }
  .chrome button { padding: 0 8px; }
  .body.inert { pointer-events: none; user-select: none; max-height: 320px; overflow: hidden; -webkit-mask-image: linear-gradient(#000 70%, transparent); mask-image: linear-gradient(#000 70%, transparent); }
  .gap { height: 14px; margin: -7px 0; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 11px; color: var(--accent); }
  .gap.live { height: 26px; margin: -6px 0; }
  .body.folded { display: none; }
  .gap.hot { background: rgba(110, 168, 254, .2); border: 1px dashed var(--accent); height: 34px; margin: -7px 0; }
  .col.hot { background: rgba(110, 168, 254, .1); outline: 1px dashed var(--accent); }
  .empty { border: 1px dashed var(--border); border-radius: 10px; padding: 24px; text-align: center; color: var(--muted); font-size: 13px; }
</style>
