<script lang="ts">
  import type { Settings } from '@shared/types'
  import MultiPick from './MultiPick.svelte'
  import ProjectSelect from './ProjectSelect.svelte'
  import { views } from '../lib/views.svelte'
  import { jira, togglMeta } from '../lib/store.svelte'
  import { guard } from '../lib/guard.svelte'
  let { onclose }: { onclose: () => void } = $props()

  let form = $state<Settings | null>(null)
  interface ViewForm { id: string; name: string; mode: 'exclude' | 'include'; statuses: string[]; projects: string[]; changedThisWeek: boolean; icon: string }
  let vf = $state<ViewForm[]>([])
  interface MapRow { key: string; projectId: string }
  let tmap = $state<MapRow[]>([])
  let msg = $state('')
  const EMOJIS = ['📋', '✅', '🔥', '🚧', '👀', '🐛', '⭐', '📌', '🔎', '🗓', '⏳', '🚀', '💡', '🧪', '📦', '🎯', '🗂', '🏁', '🛠', '💬']
  let openIcon = $state<string | null>(null)
  let baseline = $state('')
  const signature = (): string => JSON.stringify($state.snapshot({ form, vf, tmap }))
  const dirty = $derived(form !== null && signature() !== baseline)
  $effect(() => { guard.dirty = dirty; if (dirty) msg = '' })
  $effect(() => { guard.save = save; return () => { guard.dirty = false; guard.save = null } })
  const togglProjects = $derived(togglMeta.data?.projects ?? [])
  const knownStatuses = $derived([...new Set((jira.data ?? []).map((i) => i.status))].sort())
  const knownProjects = $derived([...new Set((jira.data ?? []).map((i) => i.project))].sort())

  function load(s: Settings): void {
    form = s
    tmap = Object.entries(s.toggl.projectByJiraKey).map(([key, id]) => ({ key, projectId: String(id) }))
    vf = s.jiraViews.map((v) => ({ id: v.id, name: v.name, mode: v.mode, statuses: [...v.statuses], projects: [...v.projects], changedThisWeek: v.changedThisWeek, icon: v.icon }))
    baseline = signature()
  }
  $effect(() => { window.api.getSettings().then(load) })

  async function browse(current: string, set: (v: string) => void): Promise<void> {
    const f = await window.api.pickFolder()
    if (f) set(f)
    else set(current)
  }
  type Tab = 'jira' | 'toggl' | 'claude'
  const TABS: { id: Tab; label: string }[] = [{ id: 'jira', label: 'Viste Jira' }, { id: 'toggl', label: 'Toggl' }, { id: 'claude', label: 'Claude' }]
  let tab = $state<Tab>((localStorage.getItem('settings.tab') as Tab) || 'jira')
  $effect(() => { localStorage.setItem('settings.tab', tab) })

  async function save(): Promise<boolean> {
    if (!form) return false
    const payload = $state.snapshot(form)
    payload.toggl = {
      defaultMinutes: Number(payload.toggl.defaultMinutes),
      projectByJiraKey: Object.fromEntries(tmap.filter((r) => r.key.trim() && r.projectId).map((r) => [r.key.trim().toUpperCase(), Number(r.projectId)]))
    }
    payload.jiraViews = vf.map((v) => ({ id: v.id, name: v.name, mode: v.mode, statuses: [...v.statuses], projects: [...v.projects], changedThisWeek: v.changedThisWeek, icon: v.icon }))
    const res = await window.api.saveSettings(payload)
    if (res.ok) { load(res.data); views.set(res.data); msg = 'Salvato' } else msg = res.error
    return res.ok
  }
</script>

<div class="wrap">
  <header>
    <h2>Impostazioni</h2>
    <div class="actions">
      <span class="msg" class:unsaved={dirty}>{dirty && !msg ? 'Modifiche non salvate' : msg}</span>
      <button class="primary" onclick={save}>Salva</button>
      <button onclick={onclose}>← Torna alla dashboard</button>
    </div>
  </header>

  <div class="tabs" role="tablist">
    {#each TABS as t (t.id)}
      <button role="tab" aria-selected={tab === t.id} class:on={tab === t.id} onclick={() => (tab = t.id)}>{t.label}</button>
    {/each}
  </div>

  {#if form}
    {#if tab === 'jira'}
    <section>
      <h3>Viste Jira (sidebar)</h3>
      <p class="hint">Ogni vista è un preset di filtri. Scegli se nascondere alcuni stati o mostrare solo alcuni stati; progetti vuoti = tutti. Gli stati proposti sono quelli presenti ora nelle tue issue, puoi aggiungerne altri scrivendoli.</p>
      {#each vf as v, idx (v.id)}
        <div class="vcard">
          <div class="vhead">
            <div class="iconpick">
              <button class="iconbtn" title="Scegli l'icona" onclick={() => (openIcon = openIcon === v.id ? null : v.id)}>{v.icon || (Array.from(v.name.trim())[0] ?? '?').toUpperCase()}</button>
              {#if openIcon === v.id}
                <div class="pop">
                  <div class="emojis">
                    {#each EMOJIS as e (e)}<button class:cur={v.icon === e} onclick={() => { v.icon = e; openIcon = null }}>{e}</button>{/each}
                  </div>
                  <input bind:value={v.icon} placeholder="Altra emoji..." maxlength="4" aria-label="Icona personalizzata" />
                  <button class="clr" onclick={() => { v.icon = ''; openIcon = null }}>Usa l'iniziale</button>
                </div>
              {/if}
            </div>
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
          <label class="chk"><input type="checkbox" bind:checked={v.changedThisWeek} /> Solo issue con un cambio di stato questa settimana (da lunedì)</label>
        </div>
      {/each}
      <button onclick={() => vf.push({ id: 'vista-' + Date.now(), name: '', mode: 'exclude', statuses: [], projects: [], changedThisWeek: false, icon: '' })}>+ Aggiungi vista</button>
    </section>

    {:else if tab === 'toggl'}
    <section>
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

    {:else}
    <section>
      <h3>Apri in Claude</h3>
      <p class="hint">
        Il tasto sulle issue Jira apre una nuova conversazione in Claude Desktop con il prompt già scritto: l'invio lo premi tu.
        Placeholder nel prompt: <code>{'{key}'}</code> <code>{'{url}'}</code> <code>{'{summary}'}</code>.
        Il tasto sulle PR usa il template PR del progetto (letto dalla chiave Jira nel titolo, es. <code>feat(MGWD-534): ...</code>); placeholder: <code>{'{key}'}</code> <code>{'{url}'}</code> <code>{'{title}'}</code> <code>{'{number}'}</code> <code>{'{repo}'}</code>.
        Campi vuoti nelle regole = valori di default. Claude chiede conferma della cartella.
      </p>

      <label>Cartella di default
        <div class="row">
          <input bind:value={form.claude.defaultFolder} placeholder="(vuota = decide Claude)" />
          <button onclick={() => browse(form!.claude.defaultFolder, (v) => (form!.claude.defaultFolder = v))}>Sfoglia</button>
        </div>
      </label>
      <label>Prompt di default (issue)
        <input bind:value={form.claude.defaultPrompt} />
      </label>
      <label>Prompt di default (PR)
        <input bind:value={form.claude.defaultPrPrompt} />
      </label>

      <h3>Regole per progetto</h3>
      <div class="grid head"><span>Progetto</span><span>Cartella</span><span>Prompt issue</span><span>Prompt PR</span><span></span></div>
      {#each form.claude.projects as p, idx (idx)}
        <div class="grid">
          <input bind:value={p.key} placeholder="MGWD" />
          <div class="row">
            <input bind:value={p.folder} placeholder="(default)" />
            <button onclick={() => browse(p.folder, (v) => (p.folder = v))}>…</button>
          </div>
          <input bind:value={p.prompt} placeholder="(default)" />
          <input bind:value={p.prPrompt} placeholder="(default PR)" />
          <button onclick={() => form!.claude.projects.splice(idx, 1)} title="Rimuovi">✕</button>
        </div>
      {/each}
      <button onclick={() => form!.claude.projects.push({ key: '', folder: '', prompt: '', prPrompt: '' })}>+ Aggiungi progetto</button>
    </section>
    {/if}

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
  .actions { display: flex; gap: 10px; align-items: center; }
  .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--border); margin-bottom: 12px; }
  .tabs button { background: none; border: 0; border-bottom: 2px solid transparent; border-radius: 0; padding: 8px 14px; color: var(--muted); cursor: pointer; font: inherit; }
  .tabs button.on { color: var(--text); border-bottom-color: var(--accent); }
  h2 { margin: 0; font-size: 16px; }
  h3 { font-size: 13px; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; margin: 16px 0 6px; }
  section { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 14px; }
  .hint { color: var(--muted); font-size: 13px; margin: 0 0 10px; }
  code { background: var(--bg); padding: 1px 5px; border-radius: 4px; }
  label { display: block; margin-bottom: 10px; font-size: 13px; color: var(--muted); }
  input { width: 100%; margin-top: 4px; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  .row { display: flex; gap: 6px; align-items: center; }
  .row input { margin-top: 4px; }
  .grid { display: grid; grid-template-columns: 110px 1fr 1fr 1fr 32px; gap: 8px; margin-bottom: 8px; align-items: center; }
  .grid input { margin-top: 0; }
  .vcard { border: 1px solid var(--border); border-radius: 10px; padding: 10px; margin-bottom: 10px; }
  .vhead { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
  .vhead .vname { margin-top: 0; max-width: 220px; }
  .vhead select { background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  .iconpick { position: relative; }
  .iconbtn { width: 34px; height: 32px; font-size: 16px; padding: 0; }
  .pop { position: absolute; z-index: 10; top: 38px; left: 0; width: 230px; background: var(--panel); border: 1px solid var(--border); border-radius: 8px; padding: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.45); display: flex; flex-direction: column; gap: 6px; }
  .emojis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
  .emojis button { font-size: 16px; padding: 4px 0; }
  .emojis button.cur { border-color: var(--accent); }
  .pop input { margin-top: 0; }
  .clr { font-size: 12px; color: var(--muted); }
  .chk { display: flex; align-items: center; gap: 8px; margin: 10px 0 0; color: var(--text); font-size: 13px; }
  .chk input { width: auto; margin: 0; }
  .vlabel { font-size: 12px; color: var(--muted); margin: 8px 0 4px; }
  .head { color: var(--muted); font-size: 12px; margin-bottom: 2px; }
  footer { margin-top: 12px; display: flex; gap: 12px; align-items: center; }
  .primary { border-color: var(--accent); }
  .msg { color: var(--ok); }
  .msg:empty { display: none; }
  .msg.unsaved { color: var(--warn); }
</style>
