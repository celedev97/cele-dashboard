<script lang="ts">
  import type { TogglEntry, TogglMeta, TogglUpdateInput } from '@shared/types'
  import { hhmm, withTime, hms } from '../lib/format'
  import { untrack } from 'svelte'
  import Modal from './Modal.svelte'
  import MultiPick from './MultiPick.svelte'
  import ProjectSelect from './ProjectSelect.svelte'

  let { entry, meta, onsave, onclose }: {
    entry: TogglEntry; meta: TogglMeta | null; onsave: (input: TogglUpdateInput) => Promise<string | null>; onclose: () => void
  } = $props()

  // il modale viene montato per una singola entry: i valori iniziali si leggono una volta sola
  const init = untrack(() => entry)
  let description = $state(init.description)
  let projectId = $state(init.projectId ? String(init.projectId) : '')
  let tagNames = $state<string[]>([...init.tagNames])
  let start = $state(hhmm(init.startMs))
  let end = $state(init.stopMs ? hhmm(init.stopMs) : '')
  let error = $state('')
  let busy = $state(false)

  const isNew = init.id === 0
  const projects = $derived((meta?.projects ?? []).filter((p) => p.workspaceId === entry.workspaceId))
  const unknownProject = $derived(entry.projectId != null && !projects.some((p) => p.id === entry.projectId))
  const tags = $derived((meta?.tags ?? []).filter((t) => t.workspaceId === entry.workspaceId))
  // nome -> id: tag noti + quelli gia' presenti sulla entry (anche se non piu' in lista)
  const tagIdByName = $derived.by(() => {
    const m = new Map<string, number>()
    entry.tagNames.forEach((n, i) => { if (entry.tagIds[i] != null) m.set(n.toLowerCase(), entry.tagIds[i]) })
    for (const t of tags) m.set(t.name.toLowerCase(), t.id)
    return m
  })

  async function save(): Promise<void> {
    error = ''
    if (!start) { error = 'Inizio mancante'; return }
    const startMs = withTime(entry.startMs, start)
    let stopMs: number | null = null
    if (entry.stopMs != null) {
      if (!end) { error = 'Fine mancante'; return }
      stopMs = withTime(entry.startMs, end)
      if (stopMs <= startMs) { error = 'La fine deve essere dopo l\'inizio'; return }
    }
    if (!entry.workspaceId) { error = 'Progetti e tag non caricati: aggiorna Toggl e riprova'; return }
    const pid = projectId ? Number(projectId) : null
    const input: TogglUpdateInput = {
      id: entry.id, workspaceId: entry.workspaceId, description: description.trim(), startMs, stopMs,
      projectId: pid, tagIds: tagNames.map((n) => tagIdByName.get(n.toLowerCase())).filter((x): x is number => x != null)
    }
    if (pid !== entry.projectId && pid != null) input.billable = projects.find((p) => p.id === pid)?.billable ?? false
    busy = true
    const err = await onsave(input)
    busy = false
    if (err) error = err
  }
</script>

<Modal title={isNew ? 'Nuova entry' : 'Modifica entry'} {onclose}>
  <label>Descrizione<input bind:value={description} placeholder="(senza descrizione)" /></label>
  <label>Progetto
    <ProjectSelect {projects} bind:value={projectId} unknown={unknownProject ? { value: String(entry.projectId), label: `(progetto ${entry.projectId})` } : null} />
  </label>
  <div class="lbl">Tag</div>
  <MultiPick options={tags.map((t) => t.name)} bind:selected={tagNames} allowCustom={false} />
  <div class="times">
    <label>Inizio<input type="time" step="300" bind:value={start} /></label>
    <label>Fine<input type="time" step="300" bind:value={end} disabled={entry.stopMs == null} placeholder="in corso" /></label>
    <span class="dur">{entry.stopMs == null ? 'timer in corso' : start && end ? hms(Math.max(0, (withTime(entry.startMs, end) - withTime(entry.startMs, start)) / 1000)) : ''}</span>
  </div>
  {#if !meta}<p class="hint">Progetti e tag non ancora caricati: aggiorna Toggl.</p>{/if}
  {#if error}<p class="err">{error}</p>{/if}
  <footer>
    <button onclick={onclose}>Annulla</button>
    <button class="primary" onclick={save} disabled={busy}>{busy ? 'Salvo...' : isNew ? 'Crea' : 'Salva'}</button>
  </footer>
</Modal>

<style>
  label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 10px; }
  .lbl { font-size: 12px; color: var(--muted); margin-bottom: 4px; }
  input { width: 100%; margin-top: 4px; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  .times { display: flex; gap: 12px; align-items: flex-end; margin-top: 12px; }
  .times label { margin: 0; flex: none; }
  .times input { width: 120px; }
  .dur { color: var(--muted); font-size: 13px; padding-bottom: 8px; }
  .hint { color: var(--muted); font-size: 12px; }
  .err { color: var(--bad); font-size: 13px; margin: 8px 0 0; }
  footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
  .primary { border-color: var(--accent); }
</style>
