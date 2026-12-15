<script lang="ts">
  import { prs as s } from '../lib/store.svelte'
  import type { PullRequest } from '@shared/types'
  import Panel from './Panel.svelte'
  import PrList from './PrList.svelte'
  const bad = (p: PullRequest): boolean =>
    p.checks === 'FAILURE' || p.checks === 'ERROR' || p.mergeable === 'CONFLICTING' || p.reviewDecision === 'CHANGES_REQUESTED'
  const toFix = $derived((s.data?.mine ?? []).filter(bad).length)
</script>

<Panel title="Mie PR{s.data ? ` (${s.data.mine.length})` : ''}{toFix ? ` · ${toFix} da sistemare` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if s.data}<PrList prs={s.data.mine} />{/if}
</Panel>
