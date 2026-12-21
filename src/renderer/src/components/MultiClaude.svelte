<script lang="ts">
  import ClaudeIcon from './ClaudeIcon.svelte'
  import Modal from './Modal.svelte'
  import { views } from '../lib/views.svelte'

  /** Barra azioni della selezione multipla: clic = apre Claude con il template "piu' storie"; tasto destro = lo modifica. */
  let { issues = [], cards = [], onclear, onerror }: {
    issues?: { key: string; summary: string }[]
    cards?: { title: string; url: string; board: string; list: string }[]
    onclear: () => void
    onerror: (msg: string | null) => void
  } = $props()

  const trello = $derived(cards.length > 0)
  const count = $derived(trello ? cards.length : issues.length)
  const projects = $derived(trello ? [...new Set(cards.map((c) => c.board))] : [...new Set(issues.map((i) => i.key.replace(/-\d+$/, '')))])
  let menu = $state(false)
  let text = $state('')
  let line = $state('')
  let folder = $state('')
  let err = $state('')

  async function launch(template?: string, ln?: string, fld?: string): Promise<void> {
    const res = trello
      ? await window.api.openTrelloMultiInClaude({ cards: $state.snapshot(cards), template, line: ln, folder: fld })
      : await window.api.openMultiInClaude({ issues: $state.snapshot(issues), template, line: ln, folder: fld })
    onerror(res.ok ? null : res.error)
    if (res.ok) onclear()
  }
  function openMenu(e?: MouseEvent): void {
    e?.preventDefault()
    const c = views.settings?.claude
    text = (trello ? c?.trelloMultiPrompt : c?.multiPrompt) ?? ''
    line = (trello ? c?.trelloMultiLine : c?.multiLine) ?? ''
    folder = (trello ? c?.trelloMultiFolder : c?.multiFolder) ?? ''
    err = ''
    menu = true
  }
  async function once(): Promise<void> {
    menu = false
    await launch(text.trim(), line.trim(), folder.trim())
  }
  async function save(thenOpen: boolean): Promise<void> {
    const s = views.settings
    if (!s) { err = 'Impostazioni non caricate'; return }
    if (trello) {
      s.claude.trelloMultiPrompt = text.trim()
      s.claude.trelloMultiLine = line.trim() || s.claude.trelloMultiLine
      s.claude.trelloMultiFolder = folder.trim()
    } else {
      s.claude.multiPrompt = text.trim()
      s.claude.multiLine = line.trim() || s.claude.multiLine
      s.claude.multiFolder = folder.trim()
    }
    const res = await window.api.saveSettings($state.snapshot(s))
    if (!res.ok) { err = res.error; return }
    views.set(res.data)
    menu = false
    if (thenOpen) await launch()
  }
  async function browse(): Promise<void> {
    const f = await window.api.pickFolder()
    if (f) folder = f
  }
</script>

<div class="bar" role="toolbar" aria-label="Azioni sulla selezione">
  <span class="n"><b>{count}</b> {count === 1 ? 'selezionata' : 'selezionate'}<span class="p">{projects.join(' + ')}</span></span>
  <button class="go" onclick={() => launch()} oncontextmenu={openMenu} title="Apri la selezione in Claude (tasto destro: modifica il template)"><ClaudeIcon size={14} /> Apri in Claude</button>
  <button class="link" onclick={() => openMenu()} title="Modifica il template per piu' selezioni">template</button>
  <button class="link" onclick={onclear}>deseleziona</button>
</div>

{#if menu}
  <Modal title={trello ? 'Template Claude · più card' : 'Template Claude · più storie'} onclose={() => (menu = false)}>
    <label for="mtpl">Prompt (placeholder: <code>{trello ? '{cards} {urls} {count}' : '{keys} {stories} {count}'}</code>)</label>
    <textarea id="mtpl" bind:value={text} rows="3" spellcheck="false"></textarea>
    <label for="mline">Riga di <code>{trello ? '{cards}' : '{stories}'}</code> (placeholder: <code>{trello ? '{title} {url} {board} {list}' : '{key} {summary} {url}'}</code>)</label>
    <input id="mline" bind:value={line} spellcheck="false" />
    <label for="mfld">Cartella di lavoro (vuota = cartella di default)</label>
    <div class="row">
      <input id="mfld" bind:value={folder} placeholder="(vuota)" spellcheck="false" />
      <button onclick={browse}>Sfoglia</button>
    </div>
    {#if err}<p class="err">{err}</p>{/if}
    <div class="btns">
      <button onclick={once} disabled={!text.trim()}>Apri una volta così</button>
      <button onclick={() => save(false)} disabled={!text.trim()}>Salva</button>
      <button class="primary" onclick={() => save(true)} disabled={!text.trim()}>Salva e apri</button>
    </div>
  </Modal>
{/if}

<style>
  .bar { display: flex; align-items: center; gap: 12px; padding: 8px 10px; margin-top: 8px; background: var(--bg); border: 1px solid var(--accent); border-radius: 8px; flex-wrap: wrap; }
  .n { flex: 1; min-width: 0; }
  .p { margin-left: 8px; color: var(--muted); font-size: 12px; }
  .go { display: inline-flex; align-items: center; gap: 6px; color: #d97757; border-color: #d97757; }
  label { display: block; font-size: 13px; color: var(--muted); margin: 10px 0 6px; }
  label:first-child { margin-top: 0; }
  input { width: 100%; box-sizing: border-box; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  .row { display: flex; gap: 6px; }
  .row input { flex: 1; min-width: 0; }
  code { background: var(--bg); padding: 1px 5px; border-radius: 4px; }
  textarea { width: 100%; box-sizing: border-box; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 8px; font: inherit; font-family: ui-monospace, Consolas, monospace; resize: vertical; }
  .btns { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; margin-top: 12px; }
  .primary { border-color: var(--accent); }
  .err { color: var(--bad); font-size: 13px; margin: 8px 0 0; }
</style>
