<script lang="ts">
  import type { Settings } from '@shared/types'
  import MultiPick from './MultiPick.svelte'
  import ProjectSelect from './ProjectSelect.svelte'
  import { views } from '../lib/views.svelte'
  import { jira, togglMeta } from '../lib/store.svelte'
  let { onclose }: { onclose: () => void } = $props()

  let form = $state<Settings | null>(null)
  interface ViewForm { id: string; name: string; mode: 'exclude' | 'include'; statuses: string[]; projects: string[] }
  let vf = $state<ViewForm[]>([])
  interface MapRow { key: string; projectId: string }
  let tmap = $state<MapRow[]>([])
  let msg = $state('')
  const togglProjects = $derived(togglMeta.data?.projects ?? [])
  const knownStatuses = $derived([...new Set((jira.data ?? []).map((i) => i.status))].sort())
  const knownProjects = $derived([...new Set((jira.data ?? []).map((i) => i.project))].sort())

  function load(s: Settings): void {
    form = s
    tmap = Object.entries(s.toggl.projectByJiraKey).map(([key, id]) => ({ key, projectId: String(id) }))
    vf = s.jiraViews.map((v) => ({ id: v.id, name: v.name, mode: v.mode, statuses: [...v.statuses], projects: [...v.projects] }))
  }
  $effect(() => { window.api.getSettings().then(load) })

  async function browse(current: string, set: (v: string) => void): Promise<void> {
    const f = await window.api.pickFolder()
    if (f) set(f)
    else set(current)
  }
  async function save(): Promise<void> {
    if (!form) return
    const payload = $state.snapshot(form)
    payload.toggl = {
      defaultMinutes: Number(payload.toggl.defaultMinutes),
      projectByJiraKey: Object.fromEntries(tmap.filter((r) => r.key.trim() && r.projectId).map((r) => [r.key.trim().toUpperCase(), Number(r.projectId)]))
    }
    payload.jiraViews = vf.map((v) => ({ id: v.id, name: v.name, mode: v.mode, statuses: [...v.statuses], projects: [...v.projects] }))
    const res = await window.api.saveSettings(payload)
    if (res.ok) { load(res.data); views.set(res.data); msg = 'Salvato' } else msg = res.error
  }
</script>

<div class="wrap">
  <header>
    <h2>Impostazioni</h2>
    <button onclick={onclose}>← Torna alla dashboard</button>
  </header>

  {#if form}
    <section>
      <h3>Viste Jira (sidebar)</h3>
      <p class="hint">Ogni vista è un preset di filtri. Scegli se nascondere alcuni stati o mostrare solo alcuni stati; progetti vuoti = tutti. Gli stati proposti sono quelli presenti ora nelle tue issue, puoi aggiungerne altri scrivendoli.</p>
      {#each vf as v, idx (v.id)}
        <div class="vcard">
          <div class="vhead">
            <input class="vname" bind:value={v.name} placeholder="Nome vista" />
            <select bind:value={v.mode}>
              <option value="exclude">Nascondi questi stati</option>
              <option value="include">Mostra solo questi stati</option>
            </select>
            <button onclick={() => vf.splice(idx, 1)} title="Rimuovi vista" disabled={vf.length <= 1}>✕</button>
          </div>
          <div class="vlabel">{v.mode === 'exclude' ? 'Stati nascosti' : 'Stati mostrati (nessuno = tutti)'}</div>
          <MultiPick options={knownStatuses} bind:selected={v.statuses} placeholder="Altro stato..." />
          <div class="vlabel">Progetti (nessuno = tutti)</div>
          <MultiPick options={knownProjects} bind:selected={v.projects} placeholder="Altro progetto..." />
        </div>
      {/each}
      <button onclick={() => vf.push({ id: 'vista-' + Date.now(), name: '', mode: 'exclude', statuses: [], projects: [] })}>+ Aggiungi vista</button>
    </section>

    <section style="margin-top:12px">
      <h3>Toggl</h3>
      <p class="hint">Trascinando una storia Jira sulla barra Toggl si crea una entry "CHIAVE Titolo" in coda alle altre, col progetto associato al progetto Jira. La prima volta ti viene chiesto e viene salvato qui.</p>
      <label>Durata della entry creata (minuti, multipli di 5)
        <input type="number" min="5" max="480" step="5" bind:value={form.toggl.defaultMinutes} style="max-width:120px" />
      </label>
      <div class="vlabel">Progetto Jira -> progetto Toggl</div>
      {#each tmap as r, idx (idx)}
        <div class="row" style="margin-bottom:6px">
          <input bind:value={r.key} placeholder="MGWD" style="max-width:110px;margin-top:0" />
          <div style="flex:1"><ProjectSelect projects={togglProjects} bind:value={r.projectId} none="Scegli un progetto Toggl..." /></div>
          <button onclick={() => tmap.splice(idx, 1)} title="Rimuovi">✕</button>
        </div>
      {/each}
      <button onclick={() => tmap.push({ key: '', projectId: '' })}>+ Aggiungi associazione</button>
    </section>

    <section style="margin-top:12px">
      <h3>Apri in Claude</h3>
      <p class="hint">
        Il tasto sulle issue Jira apre una nuova conversazione in Claude Desktop con il prompt già scritto: l'invio lo premi tu.
        Placeholder nel prompt: <code>{'{key}'}</code> <code>{'{url}'}</code> <code>{'{summary}'}</code>.
        Campi vuoti nelle regole = valori di default. Claude chiede conferma della cartella.
      </p>

      <label>Cartella di default
        <div class="row">
          <input bind:value={form.claude.defaultFolder} placeholder="(vuota = decide Claude)" />
          <button onclick={() => browse(form!.claude.defaultFolder, (v) => (form!.claude.defaultFolder = v))}>Sfoglia</button>
        </div>
      </label>
      <label>Prompt di default
        <input bind:value={form.claude.defaultPrompt} />
      </label>

      <h3>Regole per progetto</h3>
      <div class="grid head"><span>Progetto</span><span>Cartella</span><span>Prompt</span><span></span></div>
      {#each form.claude.projects as p, idx (idx)}
        <div class="grid">
          <input bind:value={p.key} placeholder="MGWD" />
          <div class="row">
            <input bind:value={p.folder} placeholder="(default)" />
            <button onclick={() => browse(p.folder, (v) => (p.folder = v))}>…</button>
          </div>
          <input bind:value={p.prompt} placeholder="(default)" />
          <button onclick={() => form!.claude.projects.splice(idx, 1)} title="Rimuovi">✕</button>
        </div>
      {/each}
      <button onclick={() => form!.claude.projects.push({ key: '', folder: '', prompt: '' })}>+ Aggiungi progetto</button>
    </section>

    <footer>
      <button class="primary" onclick={save}>Salva</button>
      <span class="msg">{msg}</span>
    </footer>
  {/if}
</div>

<style>
  .wrap { padding: 14px; max-width: 980px; margin: 0 auto; }
  h3:first-child { margin-top: 0; }
  header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  h2 { margin: 0; font-size: 16px; }
  h3 { font-size: 13px; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; margin: 16px 0 6px; }
  section { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 14px; }
  .hint { color: var(--muted); font-size: 13px; margin: 0 0 10px; }
  code { background: var(--bg); padding: 1px 5px; border-radius: 4px; }
  label { display: block; margin-bottom: 10px; font-size: 13px; color: var(--muted); }
  input { width: 100%; margin-top: 4px; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  .row { display: flex; gap: 6px; align-items: center; }
  .row input { margin-top: 4px; }
  .grid { display: grid; grid-template-columns: 110px 1fr 1fr 32px; gap: 8px; margin-bottom: 8px; align-items: center; }
  .grid input { margin-top: 0; }
  .vcard { border: 1px solid var(--border); border-radius: 10px; padding: 10px; margin-bottom: 10px; }
  .vhead { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
  .vhead .vname { margin-top: 0; max-width: 220px; }
  .vhead select { background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  .vlabel { font-size: 12px; color: var(--muted); margin: 8px 0 4px; }
  .head { color: var(--muted); font-size: 12px; margin-bottom: 2px; }
  footer { margin-top: 12px; display: flex; gap: 12px; align-items: center; }
  .primary { border-color: var(--accent); }
  .msg { color: var(--ok); }
</style>
