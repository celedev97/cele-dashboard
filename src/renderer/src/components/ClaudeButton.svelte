<script lang="ts">
  import ClaudeIcon from './ClaudeIcon.svelte'
  import Modal from './Modal.svelte'
  import { currentTemplate, currentFolder, saveTemplate, type TplKind } from '../lib/claudeTpl.svelte'

  /** Tasto Claude: click = apre con il template del progetto; tasto destro = modifica/sceglie il template. */
  let { kind, project, label, open, small = false }: {
    kind: TplKind; project: string; label: string; small?: boolean
    open: (template?: string, folder?: string) => Promise<void> | void
  } = $props()

  let menu = $state(false)
  let text = $state('')
  let folder = $state('')
  let err = $state('')
  const where = $derived(project || 'default')
  const hint = $derived(kind === 'pr'
    ? '{key} {url} {title} {number} {repo}'
    : kind === 'trello'
      ? '{title} {url} {desc} {board} {list} {labels} {due} {checklist}'
      : '{key} {url} {summary}')

  function openMenu(e: MouseEvent): void {
    e.preventDefault()
    e.stopPropagation()
    text = currentTemplate(kind, project)
    folder = currentFolder(project, kind)
    err = ''
    menu = true
  }
  async function save(thenOpen: boolean): Promise<void> {
    const e = await saveTemplate(kind, project, text.trim(), folder)
    if (e) { err = e; return }
    menu = false
    if (thenOpen) await open()
  }
  async function once(): Promise<void> {
    menu = false
    await open(text.trim(), folder.trim())
  }
  async function browse(): Promise<void> {
    const f = await window.api.pickFolder()
    if (f) folder = f
  }
</script>

<button class="claude" title="Apri in Claude (tasto destro: cambia template)" aria-label={label} onclick={() => open()} oncontextmenu={openMenu}><ClaudeIcon size={small ? 11 : 14} /></button>

{#if menu}
  <Modal title="Template Claude · {where} · {kind === 'pr' ? 'PR' : kind === 'trello' ? 'card Trello' : 'issue'}" onclose={() => (menu = false)}>
    <label for="tpl">Prompt (placeholder: <code>{hint}</code>)</label>
    <textarea id="tpl" bind:value={text} rows="3" spellcheck="false"></textarea>
    <label for="fld">Cartella di lavoro (vuota = decide Claude; Claude chiede conferma)</label>
    <div class="row">
      <input id="fld" bind:value={folder} placeholder="(vuota)" spellcheck="false" />
      <button onclick={browse}>Sfoglia</button>
    </div>
    {#if err}<p class="err">{err}</p>{/if}
    <div class="btns">
      <button onclick={once} disabled={!text.trim()}>Apri una volta così</button>
      <button onclick={() => save(false)} disabled={!text.trim()}>Salva per {where}</button>
      <button class="primary" onclick={() => save(true)} disabled={!text.trim()}>Salva e apri</button>
    </div>
  </Modal>
{/if}

<style>
  .claude { padding: 2px 5px; flex: none; color: #d97757; line-height: 0; align-self: flex-start; }
  label { display: block; font-size: 13px; color: var(--muted); margin-bottom: 6px; }
  label[for="fld"] { margin-top: 12px; }
  .row { display: flex; gap: 6px; }
  .row input { flex: 1; min-width: 0; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  code { background: var(--bg); padding: 1px 5px; border-radius: 4px; }
  textarea { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 8px; font: inherit; font-family: ui-monospace, Consolas, monospace; resize: vertical; }
  .btns { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; margin-top: 12px; }
  .primary { border-color: var(--accent); }
  .err { color: var(--bad); font-size: 13px; margin: 8px 0 0; }
</style>
