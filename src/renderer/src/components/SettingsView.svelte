<script lang="ts">
  import type { CredentialsInfo, CredentialsInput, Settings } from '@shared/types'
  import { MODULES } from '@shared/modules'
  import Modal from './Modal.svelte'
  import MultiPick from './MultiPick.svelte'
  import ProjectSelect from './ProjectSelect.svelte'
  import { views } from '../lib/views.svelte'
  import { update } from '../lib/update.svelte'
  import { jira, togglMeta, refreshAll } from '../lib/store.svelte'
  import { accounts } from '../lib/accounts.svelte'
  import { guard } from '../lib/guard.svelte'
  let { onclose }: { onclose: () => void } = $props()

  let form = $state<Settings | null>(null)
  interface ViewForm { id: string; name: string; mode: 'exclude' | 'include'; statuses: string[]; projects: string[]; changedThisWeek: boolean; icon: string }
  let vf = $state<ViewForm[]>([])
  interface MapRow { key: string; projectId: string }
  let tmap = $state<MapRow[]>([])
  let msg = $state('')
  // credenziali per modulo (generate dai campi dichiarati in shared/modules.ts): i segreti non tornano mai dal main;
  // campo vuoto = invariato, "Rimuovi" (drop) = cancella
  // modulo -> account (il primo e' `default`) con nome e valori dei campi; `isNew` = non ancora salvato
  interface AccForm { id: string; name: string; isNew: boolean; fields: Record<string, string> }
  let cf = $state<Record<string, AccForm[]>>({})
  let removed = $state<Record<string, string[]>>({})
  let drop = $state<Record<string, boolean>>({})
  let credInfo = $state<CredentialsInfo | null>(null)
  const EMOJIS = ['📋', '✅', '🔥', '🚧', '👀', '🐛', '⭐', '📌', '🔎', '🗓', '⏳', '🚀', '💡', '🧪', '📦', '🎯', '🗂', '🏁', '🛠', '💬']
  let openIcon = $state<string | null>(null)
  let baseline = $state('')
  const signature = (): string => JSON.stringify($state.snapshot({ form, vf, tmap, cf }))
  const dirty = $derived(form !== null && signature() !== baseline)
  $effect(() => { guard.dirty = dirty; if (dirty) msg = '' })
  $effect(() => { guard.save = save; return () => { guard.dirty = false; guard.save = null } })
  const togglProjects = $derived(togglMeta.data?.projects ?? [])
  const knownStatuses = $derived([...new Set((jira.data ?? []).map((i) => i.status))].sort())
  const knownProjects = $derived([...new Set((jira.data ?? []).map((i) => i.project))].sort())

  function load(s: Settings): void {
    s.modules ??= {}
    form = s
    tmap = Object.entries(s.toggl.projectByJiraKey).map(([key, id]) => ({ key, projectId: String(id) }))
    vf = s.jiraViews.map((v) => ({ id: v.id, name: v.name, mode: v.mode, statuses: [...v.statuses], projects: [...v.projects], changedThisWeek: v.changedThisWeek, icon: v.icon }))
    baseline = signature()
  }
  function loadCreds(c: CredentialsInfo): void {
    credInfo = c
    cf = Object.fromEntries(MODULES.map((m) => [m.id, (c.modules[m.id] ?? []).map((a) => ({ id: a.id, name: a.name, isNew: false, fields: Object.fromEntries(m.fields.map((f) => [f.key, f.secret ? '' : (a.values[f.key] ?? '')])) }))]))
    removed = {}
    drop = {}
  }
  function addAccount(moduleId: string): void {
    const m = MODULES.find((x) => x.id === moduleId)!
    cf[moduleId].push({ id: 'a' + Date.now().toString(36), name: '', isNew: true, fields: Object.fromEntries(m.fields.map((f) => [f.key, ''])) })
  }
  function removeAccount(moduleId: string, id: string): void {
    const a = cf[moduleId].find((x) => x.id === id)
    cf[moduleId] = cf[moduleId].filter((x) => x.id !== id)
    if (a && !a.isNew) (removed[moduleId] ??= []).push(id)
  }
  $effect(() => { Promise.all([window.api.getSettings(), window.api.getCredentials()]).then(([s, c]) => { loadCreds(c); load(s) }) })

  // backup trasportabile (credenziali + impostazioni) cifrato con passphrase
  let backup = $state<'export' | 'import' | null>(null)
  let pass = $state('')
  let pass2 = $state('')
  let withSettings = $state(true)
  let backupMsg = $state('')
  let backupBusy = $state(false)
  async function runBackup(): Promise<void> {
    backupMsg = ''
    if (backup === 'export' && pass !== pass2) { backupMsg = 'Le due passphrase sono diverse'; return }
    backupBusy = true
    const res = backup === 'export' ? await window.api.exportBackup(pass, withSettings) : await window.api.importBackup(pass)
    backupBusy = false
    if (!res.ok) { backupMsg = res.error; return }
    if (res.data === null) return // selettore di file annullato
    if (backup === 'import') {
      const [s, c] = await Promise.all([window.api.getSettings(), window.api.getCredentials()])
      views.set(s)
      loadCreds(c)
      load(s)
      await accounts.load()
      void refreshAll()
      msg = 'Backup importato'
    } else msg = 'Backup salvato'
    backup = null
    pass = ''
    pass2 = ''
  }

  async function browse(current: string, set: (v: string) => void): Promise<void> {
    const f = await window.api.pickFolder()
    if (f) set(f)
    else set(current)
  }
  type Tab = 'jira' | 'toggl' | 'claude' | 'cred' | 'info'
  const TABS: { id: Tab; label: string }[] = [{ id: 'jira', label: 'Viste Jira' }, { id: 'toggl', label: 'Toggl' }, { id: 'claude', label: 'Claude' }, { id: 'cred', label: 'Moduli' }, { id: 'info', label: 'Info' }]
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
    const input: CredentialsInput = {}
    for (const m of MODULES) {
      if (!m.fields.length) continue
      input[m.id] = {}
      for (const a of cf[m.id] ?? []) {
        input[m.id][a.id] = { _name: a.name, ...Object.fromEntries(m.fields.map((f) => [f.key, f.secret ? (drop[`${m.id}.${a.id}.${f.key}`] ? null : a.fields[f.key]?.trim() || undefined) : (a.fields[f.key] ?? '')])) }
      }
      for (const id of removed[m.id] ?? []) input[m.id][id] = null
    }
    const cres = await window.api.saveCredentials(input)
    if (!cres.ok) { msg = cres.error; return false }
    const res = await window.api.saveSettings(payload)
    if (!res.ok) { msg = res.error; return false }
    const credsChanged = JSON.stringify(credInfo) !== JSON.stringify(cres.data) || MODULES.some((m) => (cf[m.id] ?? []).some((a) => m.fields.some((f) => f.secret && a.fields[f.key])))
    loadCreds(cres.data); load(res.data); views.set(res.data); msg = 'Salvato'
    // con credenziali nuove ricarico subito le sezioni (Toggl: meta compresa, e' un'azione esplicita)
    await accounts.load()
    if (credsChanged) void refreshAll()
    return true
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
            <button onclick={() => vf.splice(idx - 1, 2, vf[idx], vf[idx - 1])} title="Sposta su" aria-label="Sposta su" disabled={idx === 0}>↑</button>
            <button onclick={() => vf.splice(idx, 2, vf[idx + 1], vf[idx])} title="Sposta giù" aria-label="Sposta giù" disabled={idx === vf.length - 1}>↓</button>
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

    {:else if tab === 'info'}
    <section>
      <h3>Cele Dashboard</h3>
      <p class="hint">Versione installata: <b>{update.version || '...'}</b>{#if update.info && !update.info.packaged} (build di sviluppo: nessun controllo aggiornamenti){/if}</p>
      <label class="on" style="margin-bottom:10px"><input type="checkbox" bind:checked={form.updates.auto} /> Controlla gli aggiornamenti all'avvio</label>
      <div class="row">
        <button onclick={() => update.checkNow()} disabled={update.checking}>{update.checking ? 'Controllo...' : 'Cerca aggiornamenti'}</button>
        {#if form.updates.ignored}<button onclick={() => (form!.updates.ignored = '')} title="Torna a proporre la versione saltata">Non saltare più {form.updates.ignored}</button>{/if}
      </div>
      {#if update.error}<p class="hint" style="color:var(--bad)">{update.error}</p>{/if}
      {#if update.info && !update.checking && !update.error}
        <p class="hint" style="margin-top:10px">
          {#if !update.info.packaged}Le build di sviluppo non controllano le release.
          {:else if !update.info.latest}Nessuna release pubblicata.
          {:else if update.info.available}Disponibile <b>{update.info.latest}</b>. <button class="link" onclick={() => (update.dialog = true)}>Dettagli e installazione</button>
          {:else}Sei aggiornato ({update.info.latest}).{/if}
        </p>
      {/if}
      <p class="hint"><button class="link" onclick={() => window.api.openExternal('https://github.com/celedev97/cele-dashboard/releases')}>Tutte le release su GitHub</button></p>
    </section>

    {:else if tab === 'cred'}
    <section>
      <p class="hint">
        Le credenziali restano sul tuo computer, nel processo principale dell'app: l'interfaccia non vede mai i token, solo se sono impostati.
        {#if credInfo?.encrypted}I token sono cifrati con Windows (legati al tuo utente).{:else}<b>Cifratura di sistema non disponibile: i token sono salvati in chiaro.</b>{/if}
        Un modulo spento non scarica dati e le sue card restano come segnaposto. Le card si aggiungono dalla dashboard (Modifica layout).
      </p>
      <h3>Backup e trasferimento</h3>
      <p class="hint">I token sono cifrati con Windows e legati a utente e PC: un altro computer non puo' leggerli. Per spostarli esporta un backup protetto da passphrase e importalo sull'altro PC (Impostazioni > Moduli).</p>
      <div class="row">
        <button onclick={() => { backup = 'export'; pass = ''; pass2 = ''; backupMsg = '' }}>Esporta backup...</button>
        <button onclick={() => { backup = 'import'; pass = ''; backupMsg = '' }}>Importa backup...</button>
      </div>
      {#each MODULES as m (m.id)}
        <h3 class="mh">{m.icon} {m.name}
          <label class="on"><input type="checkbox" checked={form.modules[m.id] !== false} onchange={(e) => (form!.modules[m.id] = e.currentTarget.checked)} /> Attivo</label>
        </h3>
        <p class="hint">{m.description}</p>
        {#if m.id === 'github'}
          <div class="accs">
            {#each accounts.list('github') as a (a.id)}<span class="acct">{a.name}</span>{:else}<span class="hint">Nessun account trovato: esegui <code>gh auth login</code> (una volta per account).</span>{/each}
          </div>
          <p class="hint">Per aggiungere un altro account esegui <code>gh auth login</code> di nuovo; poi riapri questa pagina o premi aggiorna. Gli account si scelgono card per card (⚙).</p>
        {:else}
          {#each cf[m.id] ?? [] as a, ai (a.id)}
            <div class="acc">
              <div class="row acchead">
                <input class="accname" bind:value={a.name} placeholder={ai === 0 ? 'Nome (es. Lavoro) — account principale' : 'Nome (es. Personale)'} autocomplete="off" />
                {#if a.id !== 'default'}<button onclick={() => removeAccount(m.id, a.id)} title="Elimina questo account">Elimina</button>{/if}
              </div>
              {#each m.fields as f (f.key)}
                {@const dk = `${m.id}.${a.id}.${f.key}`}
                <label>{f.label}{f.optional ? ' (opzionale)' : ''}
                  {#if f.secret}
                    <div class="row">
                      <input type="password" bind:value={a.fields[f.key]} disabled={drop[dk]} autocomplete="new-password"
                        placeholder={drop[dk] ? 'Verrà rimosso al salvataggio' : credInfo?.modules[m.id]?.find((x) => x.id === a.id)?.secretSet[f.key] ? '•••••••• impostato (scrivi per sostituirlo)' : 'Incolla il token'} />
                      {#if credInfo?.modules[m.id]?.find((x) => x.id === a.id)?.secretSet[f.key]}<button onclick={() => { drop[dk] = !drop[dk]; a.fields[f.key] = '' }}>{drop[dk] ? 'Annulla' : 'Rimuovi'}</button>{/if}
                    </div>
                  {:else}
                    <input bind:value={a.fields[f.key]} placeholder={f.placeholder ?? ''} autocomplete="off" spellcheck="false" />
                  {/if}
                </label>
              {/each}
            </div>
          {/each}
          <button class="addacc" onclick={() => addAccount(m.id)}>+ Aggiungi un altro account {m.name}</button>
        {/if}
      {/each}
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
      <label>Prompt per piu' storie selezionate (placeholder: <code>{'{keys}'}</code> <code>{'{stories}'}</code> <code>{'{count}'}</code>; es. <code>/asuit-epic {'{keys}'}</code>)
        <input bind:value={form.claude.multiPrompt} />
      </label>
      <label>Riga di <code>{'{stories}'}</code> (placeholder: <code>{'{key}'}</code> <code>{'{summary}'}</code> <code>{'{url}'}</code>)
        <input bind:value={form.claude.multiLine} />
      </label>
      <label>Cartella per piu' storie (vuota = cartella di default)
        <div class="row">
          <input bind:value={form.claude.multiFolder} placeholder="(vuota)" />
          <button onclick={() => browse(form!.claude.multiFolder, (v) => (form!.claude.multiFolder = v))}>Sfoglia</button>
        </div>
      </label>

      <label>Prompt per piu' card Trello selezionate (placeholder: <code>{'{cards}'}</code> <code>{'{urls}'}</code> <code>{'{count}'}</code>)
        <input bind:value={form.claude.trelloMultiPrompt} />
      </label>
      <label>Riga di <code>{'{cards}'}</code> (placeholder: <code>{'{title}'}</code> <code>{'{url}'}</code> <code>{'{board}'}</code> <code>{'{list}'}</code>)
        <input bind:value={form.claude.trelloMultiLine} />
      </label>
      <label>Cartella per piu' card Trello (vuota = cartella di default)
        <div class="row">
          <input bind:value={form.claude.trelloMultiFolder} placeholder="(vuota)" />
          <button onclick={() => browse(form!.claude.trelloMultiFolder, (v) => (form!.claude.trelloMultiFolder = v))}>Sfoglia</button>
        </div>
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

      <h3>Card Trello</h3>
      <p class="hint">
        Il tasto sulle card Trello usa questo prompt. Placeholder: <code>{'{title}'}</code> <code>{'{url}'}</code> <code>{'{desc}'}</code> <code>{'{board}'}</code> <code>{'{list}'}</code> <code>{'{labels}'}</code> <code>{'{due}'}</code> <code>{'{checklist}'}</code>.
        Le regole per board (nome esatto) sostituiscono prompt e cartella; si possono anche creare col tasto destro sul tasto Claude di una card.
      </p>
      <label>Prompt di default (card Trello)
        <textarea rows="3" bind:value={form.claude.trelloPrompt} spellcheck="false"></textarea>
      </label>
      <div class="grid head"><span>Board</span><span>Cartella</span><span>Prompt</span><span></span></div>
      {#each form.claude.trelloRules as r, idx (idx)}
        <div class="grid">
          <input bind:value={r.board} placeholder="Nome della board" />
          <div class="row">
            <input bind:value={r.folder} placeholder="(default)" />
            <button onclick={() => browse(r.folder, (v) => (r.folder = v))}>…</button>
          </div>
          <input bind:value={r.prompt} placeholder="(default Trello)" />
          <button onclick={() => form!.claude.trelloRules.splice(idx, 1)} title="Rimuovi">✕</button>
        </div>
      {/each}
      <button onclick={() => form!.claude.trelloRules.push({ board: '', folder: '', prompt: '' })}>+ Aggiungi board</button>
    </section>
    {/if}

    {#if backup}
      <Modal title={backup === 'export' ? 'Esporta backup' : 'Importa backup'} onclose={() => { if (!backupBusy) backup = null }}>
        <form onsubmit={(e) => { e.preventDefault(); void runBackup() }}>
          <label>Passphrase{backup === 'export' ? ' (minimo 8 caratteri; senza non si recupera)' : ' del backup'}
            <input type="password" bind:value={pass} autocomplete="new-password" />
          </label>
          {#if backup === 'export'}
            <label>Ripeti la passphrase<input type="password" bind:value={pass2} autocomplete="new-password" /></label>
            <label class="on" style="margin-bottom:10px"><input type="checkbox" bind:checked={withSettings} /> Includi dashboard e impostazioni (non solo le credenziali)</label>
          {:else}
            <p class="hint">Le credenziali del backup sostituiscono quelle dei campi che contiene; se include le impostazioni, sostituiscono anche dashboard e card di questo PC.</p>
          {/if}
          {#if backupMsg}<p class="hint" style="color:var(--bad)">{backupMsg}</p>{/if}
          <div class="row" style="justify-content:flex-end">
            <button type="button" onclick={() => (backup = null)} disabled={backupBusy}>Annulla</button>
            <button type="submit" class="primary" disabled={backupBusy || pass.length < (backup === 'export' ? 8 : 1)}>{backupBusy ? 'Attendi...' : backup === 'export' ? 'Scegli dove salvare' : 'Scegli il file'}</button>
          </div>
        </form>
      </Modal>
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
  .mh { display: flex; justify-content: space-between; align-items: center; }
  .on { display: flex; align-items: center; gap: 6px; margin: 0; text-transform: none; letter-spacing: 0; font-size: 12px; }
  .on input { width: auto; margin: 0; }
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
  .acc { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; margin-bottom: 10px; }
  .acchead { margin-bottom: 8px; }
  .accname { flex: 1; font-weight: 600; }
  .accs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
  .acct { border: 1px solid var(--border); border-radius: 999px; padding: 2px 10px; font-size: 13px; }
  .addacc { margin-bottom: 8px; }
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
