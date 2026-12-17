<script lang="ts">
  import type { PullRequest } from '@shared/types'
  import { ago } from '../lib/format'
  import ClaudeButton from './ClaudeButton.svelte'
  import { accounts } from '../lib/accounts.svelte'
  let claudeError = $state<string | null>(null)
  const keyOf = (p: PullRequest): string => /\b([A-Z][A-Z0-9_]*)-\d+\b/.exec(p.title)?.[1] ?? ''
  async function openClaude(p: PullRequest, template?: string, folder?: string): Promise<void> {
    const res = await window.api.openPrInClaude({ url: p.url, title: p.title, number: p.number, repo: p.repo, template, folder })
    claudeError = res.ok ? null : res.error
  }
  let { prs, showAuthor = false, module = 'github', showAccount = false }: { prs: PullRequest[]; showAuthor?: boolean; module?: string; showAccount?: boolean } = $props()

  type Tag = { text: string; kind: 'bad' | 'warn' | 'ok' | 'muted' | 'auto' | 'go' }
  /** tutti i requisiti soddisfatti (review, CI, conflitti) e non draft */
  const ready = (p: PullRequest): boolean => p.mergeState === 'CLEAN' && !p.isDraft
  function tags(p: PullRequest): Tag[] {
    const t: Tag[] = []
    if (p.mergeable === 'CONFLICTING') t.push({ text: 'conflitti', kind: 'bad' })
    if (p.reviewDecision === 'CHANGES_REQUESTED') t.push({ text: 'modifiche richieste', kind: 'bad' })
    else if (p.reviewDecision === 'APPROVED') t.push({ text: 'approvata', kind: 'ok' })
    else if (p.reviewDecision === 'REVIEW_REQUIRED') t.push({ text: 'in attesa review', kind: 'muted' })
    if (p.pendingComments) t.unshift({ text: `${p.pendingComments} commento${p.pendingComments === 1 ? '' : 'i'} da gestire`, kind: 'warn' })
    if (ready(p)) t.unshift({ text: 'pronta al merge', kind: 'go' })
    if (p.autoMerge) t.unshift({ text: 'automerge', kind: 'auto' })
    return t
  }
  const urgency = (p: PullRequest): number =>
    p.checks === 'FAILURE' || p.checks === 'ERROR' || p.mergeable === 'CONFLICTING' || p.reviewDecision === 'CHANGES_REQUESTED' ? 0 : p.checks === 'PENDING' ? 1 : 2
  interface Group { key: string; prs: PullRequest[] }
  /**
   * Raggruppa le PR in stack: B e' sopra A se il branch di destinazione di B e' il branch di A (stesso repo).
   * Ogni gruppo parte dalla PR piu' in basso (quella che punta a main) e segue la catena verso l'alto.
   */
  function buildGroups(list: PullRequest[]): Group[] {
    const byHead = new Map(list.map((p) => [`${p.repo}|${p.headRef}`, p]))
    const parentOf = (p: PullRequest): PullRequest | undefined => {
      const par = byHead.get(`${p.repo}|${p.baseRef}`)
      return par && par !== p ? par : undefined
    }
    const kids = new Map<PullRequest, PullRequest[]>()
    for (const p of list) {
      const par = parentOf(p)
      if (par) kids.set(par, [...(kids.get(par) ?? []), p])
    }
    const seen = new Set<PullRequest>()
    const walk = (p: PullRequest, out: PullRequest[]): PullRequest[] => {
      if (seen.has(p)) return out
      seen.add(p)
      out.push(p)
      for (const k of (kids.get(p) ?? []).sort((x, y) => x.number - y.number)) walk(k, out)
      return out
    }
    const groups = list.filter((p) => !parentOf(p)).map((r) => ({ key: r.url, prs: walk(r, []) }))
    // eventuali cicli/avanzi: PR da sole
    for (const p of list) if (!seen.has(p)) groups.push({ key: p.url, prs: walk(p, []) })
    return groups.sort((a, b) => Math.min(...a.prs.map(urgency)) - Math.min(...b.prs.map(urgency)))
  }
  const groups = $derived(buildGroups(prs))
  const STATE = { OPEN: 'Aperta', DRAFT: 'Draft' } as const
  const CI = {
    SUCCESS: ['ok', 'CI ok'], FAILURE: ['bad', 'CI rossa'], ERROR: ['bad', 'CI in errore'], PENDING: ['warn', 'CI in corso'], NONE: ['none', 'Nessuna CI']
  } as const
</script>

{#if claudeError}<p class="err">{claudeError}</p>{/if}
{#snippet row(p: PullRequest, pos?: number)}
  {@const ci = CI[p.checks] ?? CI.NONE}
  <ClaudeButton kind="pr" project={keyOf(p)} label="Apri {p.repo}#{p.number} in Claude" open={(t, f) => openClaude(p, t, f)} />
  <div class="icons">
    <!-- icona 1: stato della PR; icona 2: CI -->
    <div class="statecol">
      <span class="ico {p.state.toLowerCase()}" title={STATE[p.state]}>
        <svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
            <circle cx="4" cy="3.5" r="1.7" /><circle cx="4" cy="12.5" r="1.7" /><circle cx="12" cy="12.5" r="1.7" />
            <path d="M4 5.2v5.6M12 10.8V6.5a2 2 0 0 0-2-2H8" stroke-dasharray={p.state === 'DRAFT' ? '0.1 2.6' : undefined} />
        </svg>
      </span>
      {#if pos}<span class="pos" title="Posizione nello stack (1 = la base, la piu' vicina a main)">{pos}</span>{/if}
    </div>
      <span class="ico ci {ci[0]}" title={ci[1]}>
        <svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          {#if ci[0] === 'ok'}<circle cx="8" cy="8" r="6.2" /><path d="M5.2 8.2l2 2 3.6-4.2" />
          {:else if ci[0] === 'bad'}<circle cx="8" cy="8" r="6.2" /><path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" />
          {:else if ci[0] === 'warn'}<circle cx="8" cy="8" r="6.2" stroke-dasharray="9 30" class="spin" />
          {:else}<circle cx="8" cy="8" r="6.2" stroke-dasharray="2 3" /><path d="M6 8h4" />{/if}
        </svg>
      </span>
  </div>
  <div class="main">
    <button class="link title" onclick={() => window.api.openExternal(p.url)}>{p.title}</button>
    <div class="meta">{p.repo}#{p.number}{showAuthor ? ` · ${p.author}` : ''} · {ago(p.updatedAt)}{showAccount && p.account ? ` · ${accounts.name(module, p.account)}` : ''}</div>
    <div class="tags">{#each tags(p) as t}<span class="tag {t.kind}">{t.text}</span>{/each}</div>
  </div>
{/snippet}

<ul>
  {#each groups as g (g.key)}
    {#if g.prs.length > 1}
      <li class="stack">
        <div class="shead" title="PR impilate: ognuna e' basata sul branch della precedente">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 5l6-3 6 3-6 3zM2 8.5l6 3 6-3M2 11.5l6 3 6-3" /></svg>
          Stack di {g.prs.length} PR
        </div>
        {#each [...g.prs].reverse() as p, i (p.url)}
          <div class="srow">{@render row(p, g.prs.length - i)}</div>
        {/each}
      </li>
    {:else}
      <li>{@render row(g.prs[0])}</li>
    {/if}
  {:else}
    <li class="empty">Nessuna PR</li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0 0 10px; padding: 0; }
  li { display: flex; gap: 8px; padding: 7px 0; border-top: 1px solid var(--border); }
  li.stack { display: block; padding: 6px 0 2px; }
  .shead { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #b9a2ff; margin: 0 0 2px; }
  .srow { display: flex; gap: 8px; padding: 6px 0 6px 10px; margin-left: 6px; border-left: 2px solid #4a3a85; }
  .statecol { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .pos { flex: none; width: 16px; height: 16px; border-radius: 50%; background: #2a2147; color: #b9a2ff; font-size: 10px; font-weight: 700; line-height: 16px; text-align: center; }
  .icons { display: flex; gap: 5px; flex: none; margin-top: 1px; }
  .ico { display: inline-flex; line-height: 0; }
  .ico.open, .ico.ok { color: #3fb950; }
  .ico.draft, .ico.none { color: #8b929b; }
  .ico.bad { color: #f85149; }
  .ico.warn { color: #d29922; }
  .spin { transform-origin: 8px 8px; animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .main { flex: 1; min-width: 0; }
  .title { text-align: left; }
  .meta { font-size: 12px; color: var(--muted); }
  .tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
  .tag { font-size: 11px; border-radius: 6px; padding: 1px 6px; }
  .tag.bad { background: #3a1f1f; color: #f09a94; }
  .tag.warn { background: #3a2f17; color: #f2c46d; }
  .tag.ok { background: #173226; color: #7fd2a4; }
  .tag.auto { background: #2a2147; color: #b9a2ff; }
  .tag.go { background: #1b4d36; color: #9ff0c0; font-weight: 600; }
  .tag.muted { background: #232733; color: var(--muted); }
  .empty { color: var(--muted); }
  .err { color: var(--bad); font-size: 13px; margin: 0 0 6px; }
</style>
