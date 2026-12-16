<script lang="ts">
  import type { TogglEntry, TogglUpdateInput } from '@shared/types'
  import { togglView, togglMetaView, togglAccount, refreshTogglAll } from '../lib/store.svelte'
  import { views } from '../lib/views.svelte'
  import { layout } from '../lib/layout.svelte'
  import { hms, entryLabel, readableOn, durShort } from '../lib/format'
  import { workdayStatus, coverage, blocks, gaps, layoutColumns, windowBounds, viewBounds, parseWorkday } from '../lib/workday'
  import EntryEditModal from './EntryEditModal.svelte'
  import TogglStats from './TogglStats.svelte'

  let { cardId = '' }: { cardId?: string } = $props()

  // Toggl lavora su un solo account per card
  const acc = $derived(togglAccount(cardId))
  const s = $derived(togglView(acc))
  const meta = $derived(togglMetaView(acc))

  const STEP_MS = 5 * 60_000
  const ZOOMS = [80, 110, 140, 180]
  const MOVE_THRESHOLD_PX = 3

  // zoom predefinito della card ('last' = ricorda l'ultimo usato); i pulsanti +/- restano
  const zoomCfg = $derived(layout.config<string>(cardId, 'zoom') || 'last')
  const savedZoom = (): number => Math.min(ZOOMS.length - 1, Math.max(0, Number(localStorage.getItem('toggl.zoom2') ?? 1) || 0))
  let zoomIdx = $state(savedZoom())
  $effect(() => {
    const i = ZOOMS.indexOf(Number(zoomCfg))
    zoomIdx = i >= 0 ? i : savedZoom()
  })
  const pxPerHour = $derived(ZOOMS[zoomIdx])
  function zoom(d: number): void {
    zoomIdx = Math.min(ZOOMS.length - 1, Math.max(0, zoomIdx + d))
    localStorage.setItem('toggl.zoom2', String(zoomIdx))
  }

  let now = $state(new Date())
  // impostazioni della card: modo (collassabile / sempre verticale / sempre barra) e recap a destra
  const mode = $derived(layout.config<string>(cardId, 'mode') || 'toggle')
  const showStats = $derived(layout.config<string>(cardId, 'stats') !== 'none')
  const shown = (k: string): boolean => layout.config<string>(cardId, k) !== 'hide'
  const sections = $derived({ day: shown('statDay'), project: shown('statProject'), story: shown('statStory'), gaps: shown('statGaps') })
  const anyStats = $derived(showStats && (sections.day || sections.project || sections.story || sections.gaps))
  // giornata da togglare: finestra oraria e ore target configurabili
  const wd = $derived(parseWorkday(layout.config(cardId, 'startHour'), layout.config(cardId, 'endHour'), layout.config(cardId, 'targetHours')))
  const canToggle = $derived(mode === 'toggle')
  let expandedPref = $state(localStorage.getItem('toggl.expanded') === '1')
  const expanded = $derived(mode === 'expanded' ? true : mode === 'compact' ? false : expandedPref)
  let actionError = $state('')
  let dropActive = $state(false)
  let editing = $state<TogglEntry | null>(null)
  // prefisso Jira (es. MGWD) se la bozza arriva da un drop: serve a salvare l'associazione progetto la prima volta
  let jiraPrefix = $state<string | null>(null)
  // modifiche locali in corso (drag) prima del salvataggio
  let edits = $state<Record<number, { startMs: number; stopMs: number | null }>>({})
  let saving = $state<Record<number, boolean>>({})

  $effect(() => {
    const refresh = setInterval(() => void s.refresh(), 60_000)
    const tick = setInterval(() => (now = new Date()), 15_000)
    return () => { clearInterval(refresh); clearInterval(tick) }
  })
  function toggle(): void {
    if (!canToggle) return
    expandedPref = !expandedPref
    localStorage.setItem('toggl.expanded', expandedPref ? '1' : '0')
  }

  const entries = $derived(
    (s.data?.entries ?? []).map((e) => {
      const o = edits[e.id]
      return o ? { ...e, startMs: o.startMs, stopMs: o.stopMs, seconds: o.stopMs ? Math.round((o.stopMs - o.startMs) / 1000) : e.seconds } : e
    })
  )
  const cov = $derived(coverage(entries, now, wd))
  const tracked = $derived(cov.coveredSeconds)
  const w = $derived(workdayStatus(cov, now, wd))
  // intervallo mostrato: 8-14, piu' ampio se ci sono entry fuori finestra
  const vb = $derived(viewBounds(entries, now, wd))
  const hours = $derived(Array.from({ length: Math.round((vb.end - vb.start) / 3600_000) }, (_, i) => new Date(vb.start).getHours() + i))
  const bl = $derived(blocks(entries, now, vb))
  const gp = $derived(gaps(entries, now, wd))
  const cols = $derived(layoutColumns(bl))
  const gapList = $derived.by(() => {
    const b = windowBounds(now, wd)
    return gp.map((g) => ({ startMs: b.start + g.from * (b.end - b.start), endMs: b.start + g.to * (b.end - b.start), minutes: g.minutes }))
  })
  // i buchi sono calcolati sulla finestra di lavoro; per il disegno li riporto sull'intervallo mostrato
  const vgaps = $derived(gapList.map((g) => ({ from: (g.startMs - vb.start) / (vb.end - vb.start), to: (g.endMs - vb.start) / (vb.end - vb.start), minutes: g.minutes })))
  const nowFrac = $derived(Math.min(1, Math.max(0, (now.getTime() - vb.start) / (vb.end - vb.start))))
  const running = $derived(entries.find((e) => e.running) ?? null)
  const pc = (f: number): string => `${(f * 100).toFixed(2)}%`
  const projectOf = (e: TogglEntry): { name: string; color: string } | null => {
    const p = e.projectId ? meta.data?.projects.find((x) => x.id === e.projectId) : undefined
    return p ? { name: p.name, color: p.color } : null
  }

  // ---------- scrittura ----------
  // Gli oggetti di $state sono Proxy e non passano per l'IPC (structured clone): si inviano sempre snapshot.
  // Ritorna il messaggio d'errore, mai eccezioni; i dati locali cambiano solo se Toggl risponde 200.
  async function saveEntry(input: TogglUpdateInput): Promise<string | null> {
    let res
    try {
      res = await window.api.togglUpdate(acc, $state.snapshot(input))
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
    if (!res.ok) return res.error
    s.update((d) => ({ ...d, entries: d.entries.map((e) => (e.id === res.data.id ? res.data : e)) }))
    return null
  }
  function defaultMinutes(): number { return views.settings?.toggl.defaultMinutes ?? 30 }
  function newDraft(startMs: number, description = '', projectId: number | null = null, minutes = defaultMinutes()): TogglEntry {
    return {
      id: 0, description, seconds: minutes * 60, running: false, startMs, stopMs: startMs + minutes * 60_000,
      workspaceId: meta.data?.workspaceId ?? 0, projectId, tagIds: [], tagNames: []
    }
  }
  function closeModal(): void { editing = null; jiraPrefix = null }
  async function saveMapping(prefix: string, projectId: number): Promise<void> {
    const cur = views.settings
    if (!cur) return
    const saved = await window.api.saveSettings({ ...$state.snapshot(cur), toggl: { ...cur.toggl, projectByJiraKey: { ...cur.toggl.projectByJiraKey, [prefix]: projectId } } })
    if (saved.ok) views.set(saved.data)
  }
  async function saveFromModal(input: TogglUpdateInput): Promise<string | null> {
    if (editing && editing.id === 0) {
      let res
      try {
        res = await window.api.togglCreate(acc, { description: input.description, startMs: input.startMs, stopMs: input.stopMs as number, projectId: input.projectId, tagIds: [...input.tagIds] })
      } catch (e) {
        return e instanceof Error ? e.message : String(e)
      }
      if (!res.ok) return res.error
      s.update((d) => ({ ...d, entries: [...d.entries, res.data] }))
      // prima volta per questo progetto Jira: ricorda la scelta
      if (jiraPrefix && input.projectId && !views.settings?.toggl.projectByJiraKey[jiraPrefix]) await saveMapping(jiraPrefix, input.projectId)
      closeModal()
      return null
    }
    const err = await saveEntry(input)
    if (!err) closeModal()
    return err
  }

  // ---------- drag & resize (solo vista verticale) ----------
  let laneEl = $state<HTMLElement | null>(null)
  let drag: { entry: TogglEntry; kind: 'move' | 'start' | 'end'; y0: number; msPerPx: number; moved: boolean } | null = null
  const snap = (ms: number): number => Math.round(ms / STEP_MS) * STEP_MS

  function down(e: PointerEvent, entry: TogglEntry, kind: 'move' | 'start' | 'end'): void {
    if (e.button !== 0 || !laneEl) return
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag = { entry: { ...entry }, kind, y0: e.clientY, msPerPx: (vb.end - vb.start) / laneEl.clientHeight, moved: false }
  }
  function move(e: PointerEvent): void {
    if (!drag) return
    const dy = e.clientY - drag.y0
    if (!drag.moved && Math.abs(dy) < MOVE_THRESHOLD_PX) return
    drag.moved = true
    const { entry, kind } = drag
    if (entry.running) return // il timer in corso non si sposta: solo click per modificarlo
    const delta = dy * drag.msPerPx
    const dur = (entry.stopMs as number) - entry.startMs
    let startMs = entry.startMs
    let stopMs = entry.stopMs as number
    if (kind === 'move') {
      startMs = snap(entry.startMs + delta)
      stopMs = startMs + dur
    } else if (kind === 'start') {
      startMs = Math.min(snap(entry.startMs + delta), stopMs - STEP_MS)
    } else {
      stopMs = Math.max(snap(stopMs + delta), startMs + STEP_MS)
    }
    edits = { ...edits, [entry.id]: { startMs, stopMs } }
  }
  async function up(): Promise<void> {
    const d = drag
    drag = null
    if (!d) return
    if (!d.moved) { editing = d.entry; return } // click, non trascinamento
    const ed = edits[d.entry.id]
    if (!ed || d.entry.running) { clear(d.entry.id); return }
    if (ed.startMs === d.entry.startMs && ed.stopMs === d.entry.stopMs) { clear(d.entry.id); return }
    actionError = ''
    saving = { ...saving, [d.entry.id]: true } // il blocco resta "in attesa" finche' Toggl non risponde
    const err = await saveEntry({
      id: d.entry.id, workspaceId: d.entry.workspaceId, description: d.entry.description,
      startMs: ed.startMs, stopMs: ed.stopMs, projectId: d.entry.projectId, tagIds: [...d.entry.tagIds]
    })
    const { [d.entry.id]: _done, ...rest } = saving
    saving = rest
    clear(d.entry.id) // se err: torna ai valori di Toggl; se ok: s.update ha gia' applicato la risposta
    if (err) actionError = `Modifica non salvata su Toggl: ${err}`
  }
  function clear(id: number): void {
    const { [id]: _drop, ...rest } = edits
    edits = rest
  }

  // ---------- drop di una storia Jira ----------
  const isJiraDrag = (e: DragEvent): boolean => !!e.dataTransfer?.types.includes('application/x-jira')
  function over(e: DragEvent): void {
    if (!isJiraDrag(e)) return
    e.preventDefault()
    dropActive = true
  }
  function drop(e: DragEvent): void {
    dropActive = false
    if (!isJiraDrag(e)) return
    e.preventDefault()
    let j: { key?: unknown; summary?: unknown }
    try { j = JSON.parse(e.dataTransfer?.getData('application/x-jira') ?? '') } catch { return }
    const m = typeof j.key === 'string' ? /^([A-Z][A-Z0-9_]*)-\d+$/.exec(j.key) : null
    if (!m || typeof j.summary !== 'string') return
    actionError = ''
    // va nel buco: quello sotto il puntatore (vista verticale), altrimenti il primo non togglato
    let gap = null as (typeof gapList)[number] | null
    if (expanded && laneEl) {
      const r = laneEl.getBoundingClientRect()
      if (e.clientY >= r.top && e.clientY <= r.bottom) {
        const t = vb.start + ((e.clientY - r.top) / r.height) * (vb.end - vb.start)
        gap = gapList.find((g) => t >= g.startMs && t <= g.endMs) ?? null
      }
    }
    gap ??= gapList[0] ?? null
    let startMs: number
    let minutes = defaultMinutes()
    if (gap) {
      startMs = Math.round(gap.startMs)
      minutes = Math.max(5, Math.min(minutes, Math.floor((gap.endMs - gap.startMs) / 60_000 / 5) * 5)) // non sborda il buco
    } else {
      const done = entries.filter((x) => !x.running && x.stopMs != null)
      startMs = running ? snap(now.getTime()) : done.length ? Math.max(...done.map((x) => x.stopMs as number)) : windowBounds(now, wd).start
    }
    jiraPrefix = m[1]
    editing = newDraft(startMs, `${j.key} ${j.summary}`, views.settings?.toggl.projectByJiraKey[m[1]] ?? null, minutes)
  }

  // ---------- click su un punto vuoto: nuova entry ----------
  function laneClick(e: MouseEvent): void {
    if (e.target !== e.currentTarget || !laneEl) return
    const r = laneEl.getBoundingClientRect()
    jiraPrefix = null
    editing = newDraft(snap(vb.start + ((e.clientY - r.top) / r.height) * (vb.end - vb.start)))
  }
</script>

<section class="bar" class:drop={dropActive} aria-label="Toggl oggi" ondragover={over} ondragleave={() => (dropActive = false)} ondrop={drop}>
  <!-- tutta la riga e' un accordion; i pulsanti interni (aggiorna, zoom, freccia) restano indipendenti -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="top" class:static={!canToggle} role={canToggle ? 'button' : undefined} tabindex={canToggle ? 0 : undefined} aria-expanded={canToggle ? expanded : undefined}
    onclick={(e) => { if (!(e.target as HTMLElement).closest('button')) toggle() }}
    onkeydown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); toggle() } }}>
    <div class="sum">
      <b class="big">{hms(tracked)}</b><span class="m">&nbsp;su {hms(wd.targetSeconds)}</span>
      {#if cov.overlapSeconds >= 60}<span class="late" title="Entry sovrapposte: il tempo in comune conta una volta sola">&nbsp;· {hms(cov.overlapSeconds)} sovrapposte</span>{/if}
      {#if s.data}
        {#if w.finished}<span class="ok">&nbsp;· giornata completa</span>
        {:else}
          {#if w.behindSeconds > 0}<span class="late">&nbsp;· {hms(w.behindSeconds)} di ritardo</span>{:else}<span class="ok">&nbsp;· in pari</span>{/if}
          <span class="m">&nbsp;· mancano {hms(w.remainingSeconds)}</span>
        {/if}
      {/if}
    </div>
    <div class="right">
      {#if running}<span class="run" title={entryLabel(running.description)}>▶ {entryLabel(running.description)}</span>{/if}
      {#if s.error}<span class="err" title={s.error}>errore Toggl</span>{/if}
      <button class="icon" class:spin={s.loading} onclick={() => refreshTogglAll(acc)} disabled={s.loading} title="Aggiorna Toggl (anche progetti e tag)" aria-label="Aggiorna Toggl">↻</button>
      {#if expanded}
        <button class="icon" onclick={() => zoom(-1)} disabled={zoomIdx === 0} title="Zoom indietro" aria-label="Zoom indietro">-</button>
        <button class="icon" onclick={() => zoom(1)} disabled={zoomIdx === ZOOMS.length - 1} title="Zoom avanti" aria-label="Zoom avanti">+</button>
      {/if}
      {#if canToggle}<button class="icon" onclick={toggle} title={expanded ? 'Comprimi' : 'Espandi in verticale (qui puoi spostare e ridimensionare)'} aria-label="Espandi o comprimi Toggl">{expanded ? '▴' : '▾'}</button>{/if}
    </div>
  </div>
  {#if actionError}<p class="actionerr">{actionError} <button class="link" onclick={() => (actionError = '')}>chiudi</button></p>{/if}

  <div class="acc" class:open={!expanded} inert={expanded}><div class="in">
    <div class="h">
      <div class="track">
        {#each vgaps as g}<div class="gap" style="left:{pc(g.from)};width:{pc(g.to - g.from)}" title="Non togglato: {g.minutes}m"></div>{/each}
        {#each bl as b (b.entry.id)}
          {@const pr = projectOf(b.entry)}
          <button class="blk" class:live={b.entry.running} style="left:{pc(b.from)};width:{pc(b.to - b.from)};{pr ? `background:${pr.color}` : ''}" title="{entryLabel(b.entry.description)} · {hms(b.entry.seconds)}{pr ? ` · ${pr.name}` : ''}" onclick={() => (editing = b.entry)} aria-label="Modifica {entryLabel(b.entry.description)}"></button>
        {/each}
        <div class="now" style="left:{pc(nowFrac)}"></div>
      </div>
      <div class="ticks">{#each hours as hr}<span>{hr}</span>{/each}</div>
    </div>
  </div></div>
  <div class="acc" class:open={expanded} inert={!expanded}><div class="in">
    <div class="exp" class:nostats={!anyStats}>
    <div class="left">
    <div class="v" style="height:{hours.length * pxPerHour}px">
      {#each hours as hr, i}
        <div class="hl" style="top:{i * pxPerHour}px"><span>{hr}:00</span></div>
      {/each}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="lane" bind:this={laneEl} onclick={laneClick} title="Clic su un punto vuoto per aggiungere una entry">
        {#each vgaps as g}
          <div class="vgap" style="top:{pc(g.from)};height:{pc(g.to - g.from)}"><span>non togglato · {g.minutes}m</span></div>
        {/each}
        {#each bl as b (b.entry.id)}
          {@const pr = projectOf(b.entry)}
          {@const bg = pr?.color ?? '#3fa56d'}
          {@const heightPx = (b.to - b.from) * hours.length * pxPerHour}
          {@const dur = durShort(b.entry.running ? Math.max(0, (now.getTime() - b.entry.startMs) / 1000) : b.entry.seconds)}
          {@const pos = cols.get(b.entry.id) ?? { col: 0, cols: 1 }}
          {@const lines = Math.max(1, Math.floor((heightPx - 6) / 15))}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="vblk" class:pending={saving[b.entry.id]} class:live={b.entry.running} class:fixed={b.entry.running}
            style="top:{pc(b.from)};height:{pc(b.to - b.from)};left:{pc(pos.col / pos.cols)};width:{pc(1 / pos.cols)};background:{bg};color:{readableOn(bg)}"
            title="{entryLabel(b.entry.description)} · {hms(b.entry.seconds)}{pr ? ` · ${pr.name}` : ''}"
            onpointerdown={(e) => down(e, b.entry, 'move')} onpointermove={move} onpointerup={up} onpointercancel={() => { drag = null; clear(b.entry.id) }}>
            {#if !b.entry.running}<div class="rz top" onpointerdown={(e) => down(e, b.entry, 'start')}></div>{/if}
            <div class="line">
              <span class="d">{dur}</span>
              <span class="t" style="-webkit-line-clamp:{lines}">{entryLabel(b.entry.description)}</span>
            </div>
            {#if pr && heightPx >= 80}<span class="p">{pr.name}</span>{/if}
            {#if !b.entry.running}<div class="rz bot" onpointerdown={(e) => down(e, b.entry, 'end')}></div>{/if}
          </div>
        {/each}
        <div class="vnow" style="top:{pc(nowFrac)}"></div>
      </div>
    </div>
    </div>
    {#if anyStats}<TogglStats {wd} {sections} {entries} {now} {tracked} {cov} status={w} {gapList} projects={meta.data?.projects ?? []} />{/if}
    </div>
  </div></div>
</section>

{#if editing}
  <EntryEditModal entry={editing} meta={meta.data} onsave={saveFromModal} onclose={closeModal} />
{/if}

<style>
  .bar { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 10px 14px; }
  .bar.drop { outline: 2px dashed var(--accent); outline-offset: -2px; }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 12px; cursor: pointer; user-select: none; border-radius: 8px; }
  .top.static { cursor: default; }
  .top:focus-visible { outline: 1px solid var(--accent); outline-offset: 4px; }
  .big { font-size: 20px; font-weight: 600; }
  .m { color: var(--muted); }
  .ok { color: var(--ok); }
  .late { color: var(--warn); }
  .err { color: var(--bad); font-size: 12px; }
  .actionerr { color: var(--bad); font-size: 13px; margin: 6px 0 0; }
  .right { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .run { color: var(--ok); font-size: 12px; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .icon { width: 26px; height: 26px; padding: 0; border-radius: 50%; line-height: 1; }
  .spin { animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  /* accordion: i due contenuti restano montati e si scambiano animando l'altezza (grid 0fr -> 1fr) */
  .acc { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows .35s cubic-bezier(.2, .8, .2, 1), opacity .25s ease; }
  .acc.open { grid-template-rows: 1fr; opacity: 1; }
  .acc > .in { overflow: hidden; min-height: 0; }
  @media (prefers-reduced-motion: reduce) { .acc { transition: none; } }
  .h { margin-top: 10px; }
  .track { position: relative; height: 14px; background: #2a2f3b; border-radius: 4px; overflow: hidden; }
  .blk { position: absolute; top: 0; bottom: 0; padding: 0; border: 0; border-radius: 0; background: #3fa56d; border-right: 1px solid #14161b; cursor: pointer; }
  .blk.live { background: #5cc88a; }
  .gap { position: absolute; top: 0; bottom: 0; background: repeating-linear-gradient(45deg, #5a4520, #5a4520 3px, #2a2f3b 3px, #2a2f3b 6px); }
  .now { position: absolute; top: 0; bottom: 0; width: 2px; background: #fff; opacity: .85; pointer-events: none; }
  .ticks { display: grid; grid-template-columns: repeat(6, 1fr); color: var(--muted); font-size: 11px; margin-top: 3px; }
  .exp { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 16px; margin-top: 10px; align-items: start; }
  .exp.nostats { grid-template-columns: minmax(0, 1fr); }
  @media (max-width: 1000px) { .exp { grid-template-columns: 1fr; } }
  .v { position: relative; }
  .hl { position: absolute; left: 0; right: 0; border-top: 1px solid var(--border); height: 0; }
  .hl span { position: absolute; top: 2px; left: 0; font-size: 11px; color: var(--muted); }
  .lane { cursor: copy; position: absolute; left: 46px; right: 0; top: 0; bottom: 0; }
  .vblk { position: absolute; border-radius: 5px; padding: 1px 8px; font-size: 12px; overflow: hidden; border: 1px solid #14161b; cursor: grab; touch-action: none; user-select: none; }
  .vblk.fixed { cursor: pointer; }
  .vblk.pending { opacity: .55; pointer-events: none; }
  .vblk:active { cursor: grabbing; }
  .vblk .p { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.25; }
  .vblk .t { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.25; word-break: break-word; }
  .vblk .p { opacity: .75; font-size: 11px; }
  .vblk .line { display: flex; gap: 8px; align-items: baseline; }
  .vblk .line .t { flex: 1; min-width: 0; }
  .vblk .d { font-size: 12px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; flex: none; min-width: 52px; }
  .rz { position: absolute; left: 0; right: 0; height: 6px; cursor: ns-resize; }
  .rz.top { top: 0; } .rz.bot { bottom: 0; }
  .rz:hover { background: rgba(255, 255, 255, .35); }
  .vgap { position: absolute; left: 0; right: 0; border: 1px dashed var(--warn); border-radius: 5px; color: var(--warn); font-size: 12px; padding: 2px 8px; overflow: hidden; pointer-events: none; }
  .vnow { position: absolute; left: -6px; right: 0; border-top: 2px solid #fff; opacity: .8; pointer-events: none; }
</style>
