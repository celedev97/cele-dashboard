<script lang="ts">
  import { prs as s } from '../lib/store.svelte'
  import type { PullRequest } from '@shared/types'
  import Panel from './Panel.svelte'
  import PrList from './PrList.svelte'
  const bad = (p: PullRequest): boolean =>
    p.checks === 'FAILURE' || p.checks === 'ERROR' || p.mergeable === 'CONFLICTING' || p.reviewDecision === 'CHANGES_REQUESTED'
  const toFix = $derived((s.data?.mine ?? []).filter(bad).length)
</script>

<Panel title="Pull request{toFix ? ` · ${toFix} da sistemare` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if s.data}
    <h3>Mie ({s.data.mine.length})</h3>
    <PrList prs={s.data.mine} />
    <h3>Review richieste a me ({s.data.reviewRequested.length})</h3>
    <PrList prs={s.data.reviewRequested} showAuthor />
  {/if}
</Panel>

<style>
  h3 { margin: 4px 0; font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
</style>
