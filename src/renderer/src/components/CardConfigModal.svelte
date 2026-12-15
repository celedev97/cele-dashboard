<script lang="ts">
  import { cardType, type ConfigField } from '@shared/modules'
  import { layout } from '../lib/layout.svelte'
  import { views } from '../lib/views.svelte'
  import { moduleOfCard } from '@shared/modules'
  import { accounts } from '../lib/accounts.svelte'
  import Modal from './Modal.svelte'
  let { cardId, onclose }: { cardId: string; onclose: () => void } = $props()

  const type = $derived(layout.card(cardId)?.type ?? '')
  const moduleId = $derived(moduleOfCard(type)?.id ?? '')
  // con un solo account il campo "Account" non serve
  const fields = $derived((cardType(type)?.configFields ?? []).filter((f) => f.kind !== 'accounts' || accounts.list(moduleId).length > 1))
  // copia di lavoro: si applica solo con Salva
  const initial = (f: ConfigField): string | string[] => {
    const v = layout.config<unknown>(cardId, f.key)
    if (f.kind === 'text') return typeof v === 'string' ? v : ''
    if (f.kind === 'select') return typeof v === 'string' && f.options?.some((o) => o.value === v) ? v : (f.options?.[0]?.value ?? '')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  }
  // svelte-ignore state_referenced_locally
  let draft = $state<Record<string, string | string[]>>(Object.fromEntries((cardType(layout.card(cardId)?.type ?? '')?.configFields ?? []).map((f) => [f.key, initial(f)])))
  // le liste si modificano come testo (una voce per riga)
  // svelte-ignore state_referenced_locally
  let listText = $state<Record<string, string>>(Object.fromEntries((cardType(layout.card(cardId)?.type ?? '')?.configFields ?? []).filter((f) => f.kind === 'list').map((f) => [f.key, (initial(f) as string[]).join('\n')])))

  function toggleView(key: string, id: string): void {
    const cur = new Set(draft[key] as string[])
    if (cur.has(id)) cur.delete(id)
    else cur.add(id)
    draft[key] = [...cur]
  }
  function save(): void {
    const patch: Record<string, unknown> = {}
    for (const f of fields) {
      if (f.kind === 'text') patch[f.key] = (draft[f.key] as string).trim()
      else if (f.kind === 'select') patch[f.key] = draft[f.key]
      else if (f.kind === 'list') patch[f.key] = listText[f.key].split('\n').map((x) => x.trim()).filter(Boolean)
      else patch[f.key] = draft[f.key]
    }
    layout.setConfigs(cardId, patch)
    onclose()
  }
</script>

<Modal title="Impostazioni · {layout.title(cardId)}" {onclose}>
  {#if !fields.length}<p class="none">Questa card non ha opzioni.</p>{/if}
  {#each fields as f (f.key)}
    <div class="f">
      <span class="lbl">{f.label}</span>
      {#if f.kind === 'text'}
        <input bind:value={draft[f.key] as string} placeholder={f.placeholder ?? ''} />
      {:else if f.kind === 'select'}
        <select bind:value={draft[f.key] as string}>
          {#each f.options ?? [] as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
        </select>
      {:else if f.kind === 'accounts' && f.single}
        <select value={(draft[f.key] as string[])[0] ?? ''} onchange={(e) => (draft[f.key] = e.currentTarget.value ? [e.currentTarget.value] : [])}>
          {#each accounts.list(moduleId) as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
        </select>
      {:else if f.kind === 'accounts'}
        <div class="checks">
          {#each accounts.list(moduleId) as a (a.id)}
            <label class="chk"><input type="checkbox" checked={(draft[f.key] as string[]).includes(a.id)} onchange={() => toggleView(f.key, a.id)} /> {a.name}</label>
          {/each}
        </div>
      {:else if f.kind === 'list'}
        <textarea rows="4" bind:value={listText[f.key]} placeholder={f.placeholder ?? ''} spellcheck="false"></textarea>
      {:else}
        <div class="checks">
          {#each views.list as v (v.id)}
            <label class="chk"><input type="checkbox" checked={(draft[f.key] as string[]).includes(v.id)} onchange={() => toggleView(f.key, v.id)} /> {v.icon} {v.name}</label>
          {/each}
        </div>
      {/if}
      {#if f.hint}<span class="hint">{f.hint}</span>{/if}
    </div>
  {/each}
  <div class="btns">
    <button onclick={onclose}>Annulla</button>
    <button class="primary" onclick={save}>Salva</button>
  </div>
</Modal>

<style>
  .f { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
  .lbl { font-size: 13px; color: var(--muted); }
  .hint { font-size: 12px; color: var(--muted); }
  .none { color: var(--muted); }
  input:not([type='checkbox']), textarea, select { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font: inherit; }
  textarea { resize: vertical; }
  .checks { display: flex; flex-direction: column; gap: 4px; }
  .chk { display: flex; align-items: center; gap: 8px; color: var(--text); font-size: 13px; }
  .btns { display: flex; justify-content: flex-end; gap: 8px; }
  .primary { border-color: var(--accent); }
</style>
