<script lang="ts">
  import type { TogglEntry, TogglProject } from '@shared/types'
  import { hms, durShort } from '../lib/format'
  import { groupSeconds, windowBounds, type WorkdayCfg, type WorkdayStatus, type Coverage } from '../lib/workday'

  let { entries, now, tracked, cov, status, gapList, projects, wd, sections }: {
    entries: TogglEntry[]
    now: Date
    tracked: number
    cov: Coverage
    status: WorkdayStatus
    gapList: { startMs: number; endMs: number; minutes: number }[]
    projects: TogglProject[]
    wd: WorkdayCfg
    sections: { day: boolean; project: boolean; story: boolean; gaps: boolean }
  } = $props()
  const range = $derived(`${wd.startHour}-${wd.endHour}`)

  const clock = (ms: number): string => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
  const byProject = $derived(groupSeconds(entries, now, (e) => (e.projectId ? String(e.projectId) : '')))
  const byStory = $derived(groupSeconds(entries, now, (e) => /^([A-Z][A-Z0-9_]*-\d+)/.exec(e.description)?.[1] ?? null))
  const projectOf = (key: string): { name: string; color: string } => {
    const p = projects.find((x) => String(x.id) === key)
    return p ? { name: p.name, color: p.color } : { name: key ? `Progetto ${key}` : 'Senza progetto', color: '#6b7385' }
  }
  const closing = $derived(new Date(Math.max(now.getTime(), windowBounds(now, wd).start) + status.remainingSeconds * 1000))
  const total = $derived(Math.max(tracked, 1))
</script>

<div class="stats">
  {#if sections.day}<div class="card">
    <h3>Giornata</h3>
    <dl>
      <dt>Coperto {range}</dt><dd>{hms(tracked)} / {hms(wd.targetSeconds)}</dd>
      <dt>Atteso adesso</dt><dd>{hms(status.expectedSeconds)}</dd>
      <dt>Ritardo</dt><dd class:late={status.behindSeconds > 0}>{status.behindSeconds > 0 ? hms(status.behindSeconds) : 'nessuno'}</dd>
      <dt>Mancanti</dt><dd>{status.finished ? 'completa' : hms(status.remainingSeconds)}</dd>
      <dt>Chiusura stimata</dt><dd>{status.finished ? '-' : clock(closing.getTime())}</dd>
      {#if cov.overlapSeconds >= 60}<dt>Sovrapposte</dt><dd class="late" title="Tempo togglato due volte nello stesso orario: non conta">{hms(cov.overlapSeconds)}</dd>{/if}
      {#if cov.outsideSeconds >= 60}<dt>Fuori {range}</dt><dd title="Non conta per il target">{hms(cov.outsideSeconds)}</dd>{/if}
    </dl>
  </div>{/if}

  {#if sections.project}<div class="card">
    <h3>Per progetto</h3>
    {#each byProject as g (g.key)}
      {@const p = projectOf(g.key)}
      <div class="row"><span class="dot" style="background:{p.color}"></span><span class="name">{p.name}</span><span class="v">{durShort(g.seconds)}</span></div>
      <div class="bar"><div style="width:{Math.min(100, (g.seconds / total) * 100)}%;background:{p.color}"></div></div>
    {:else}<p class="empty">Niente ancora</p>{/each}
  </div>{/if}

  {#if sections.story}<div class="card">
    <h3>Per storia</h3>
    {#each byStory as g (g.key)}
      <div class="row"><span class="name">{g.key}</span><span class="v">{durShort(g.seconds)}</span></div>
    {:else}<p class="empty">Nessuna storia</p>{/each}
  </div>{/if}

  {#if sections.gaps}<div class="card">
    <h3>Buchi non togglati</h3>
    {#each gapList as g (g.startMs)}
      <div class="row"><span class="name">{clock(g.startMs)} - {clock(g.endMs)}</span><span class="v late">{durShort(g.minutes * 60)}</span></div>
    {:else}<p class="empty">Nessun buco</p>{/each}
  </div>{/if}
</div>

<style>
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 10px; align-content: start; }
  .card { background: #20242e; border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
  h3 { margin: 0 0 8px; font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; font-weight: 500; }
  dl { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; margin: 0; }
  dt { color: var(--muted); }
  dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  .late { color: var(--warn); }
  .row { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .v { font-variant-numeric: tabular-nums; color: var(--muted); }
  .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .bar { height: 3px; background: #2a2f3b; border-radius: 2px; margin-top: 3px; }
  .bar div { height: 100%; border-radius: 2px; }
  .empty { color: var(--muted); margin: 0; }
</style>
