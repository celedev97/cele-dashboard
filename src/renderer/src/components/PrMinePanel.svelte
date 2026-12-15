<script lang="ts">
  import { prs as s } from '../lib/store.svelte'
  import type { PullRequest } from '@shared/types'
  import Panel from './Panel.svelte'
  import PrList from './PrList.svelte'
  const bad = (p: PullRequest): boolean =>
    p.checks === 'FAILURE' || p.checks === 'ERROR' || p.mergeable === 'CONFLICTING' || p.reviewDecision === 'CHANGES_REQUESTED'
  const open = $derived(s.data?.mine ?? [])
  const toFix = $derived(open.filter(bad).length)
  const ready = $derived(open.filter((p) => p.mergeState === 'CLEAN' && !p.isDraft).length)
  const auto = $derived(open.filter((p) => p.autoMerge).length)
</script>

<Panel title="Mie PR{s.data ? ` (${open.length})` : ''}{toFix ? ` · ${toFix} da sistemare` : ''}{ready ? ` · ${ready} pronte al merge` : ''}{auto ? ` · ${auto} automerge` : ''}{s.data?.mergedToday ? ` · ${s.data.mergedToday} mergiat${s.data.mergedToday === 1 ? 'a' : 'e'} oggi` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if s.data}<PrList prs={s.data.mine} />{/if}
</Panel>
