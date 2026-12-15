<script lang="ts">
  import type { PullRequest } from '@shared/types'
  import { ago } from '../lib/format'
  import ClaudeButton from './ClaudeButton.svelte'
  let claudeError = $state<string | null>(null)
  const keyOf = (p: PullRequest): string => /\b([A-Z][A-Z0-9_]*)-\d+\b/.exec(p.title)?.[1] ?? ''
  async function openClaude(p: PullRequest, template?: string, folder?: string): Promise<void> {
    const res = await window.api.openPrInClaude({ url: p.url, title: p.title, number: p.number, repo: p.repo, template, folder })
    claudeError = res.ok ? null : res.error
  }
  let { prs, showAuthor = false }: { prs: PullRequest[]; showAuthor?: boolean } = $props()

  type Tag = { text: string; kind: 'bad' | 'warn' | 'ok' | 'muted' }
  function tags(p: PullRequest): Tag[] {
    const t: Tag[] = []
    if (p.checks === 'FAILURE' || p.checks === 'ERROR') t.push({ text: 'CI rossa', kind: 'bad' })
    else if (p.checks === 'PENDING') t.push({ text: 'CI in corso', kind: 'warn' })
    else if (p.checks === 'SUCCESS') t.push({ text: 'CI ok', kind: 'ok' })
    if (p.mergeable === 'CONFLICTING') t.push({ text: 'conflitti', kind: 'bad' })
    if (p.reviewDecision === 'CHANGES_REQUESTED') t.push({ text: 'modifiche richieste', kind: 'bad' })
    else if (p.reviewDecision === 'APPROVED') t.push({ text: 'approvata', kind: 'ok' })
    else if (p.reviewDecision === 'REVIEW_REQUIRED') t.push({ text: 'in attesa review', kind: 'muted' })
    if (p.isDraft) t.push({ text: 'draft', kind: 'muted' })
    return t
  }
  const urgency = (p: PullRequest): number =>
    p.checks === 'FAILURE' || p.checks === 'ERROR' || p.mergeable === 'CONFLICTING' || p.reviewDecision === 'CHANGES_REQUESTED' ? 0 : p.checks === 'PENDING' ? 1 : 2
  const sorted = $derived([...prs].sort((a, b) => urgency(a) - urgency(b)))
  const dot = ['var(--bad)', 'var(--warn)', 'var(--ok)']
</script>

{#if claudeError}<p class="err">{claudeError}</p>{/if}
<ul>
  {#each sorted as p (p.url)}
    <li>
      <span class="dot" style="background:{dot[urgency(p)]}"></span>
      <div class="main">
        <button class="link title" onclick={() => window.api.openExternal(p.url)}>{p.title}</button>
        <div class="meta">{p.repo}#{p.number}{showAuthor ? ` · ${p.author}` : ''} · {ago(p.updatedAt)}</div>
        <div class="tags">{#each tags(p) as t}<span class="tag {t.kind}">{t.text}</span>{/each}</div>
      </div>
      <ClaudeButton kind="pr" project={keyOf(p)} label="Apri {p.repo}#{p.number} in Claude" open={(t, f) => openClaude(p, t, f)} />
    </li>
  {:else}
    <li class="empty">Nessuna PR</li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0 0 10px; padding: 0; }
  li { display: flex; gap: 8px; padding: 7px 0; border-top: 1px solid var(--border); }
  .dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; flex: none; }
  .main { flex: 1; min-width: 0; }
  .title { text-align: left; }
  .meta { font-size: 12px; color: var(--muted); }
  .tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
  .tag { font-size: 11px; border-radius: 6px; padding: 1px 6px; }
  .tag.bad { background: #3a1f1f; color: #f09a94; }
  .tag.warn { background: #3a2f17; color: #f2c46d; }
  .tag.ok { background: #173226; color: #7fd2a4; }
  .tag.muted { background: #232733; color: var(--muted); }
  .empty { color: var(--muted); }
  .err { color: var(--bad); font-size: 13px; margin: 0 0 6px; }
</style>
