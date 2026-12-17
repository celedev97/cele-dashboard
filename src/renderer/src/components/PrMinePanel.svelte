<script lang="ts">
  let { cardId = '' }: { cardId?: string } = $props()
  import { layout } from '../lib/layout.svelte'
  import { prFilter } from '../lib/repos'
  import { prsView, forgejoView } from '../lib/store.svelte'
  import { cardAccounts } from '../lib/accounts.svelte'
  import type { PullRequest } from '@shared/types'
  import Panel from './Panel.svelte'
  import PrList from './PrList.svelte'
  const forgejo = $derived(layout.card(cardId)?.type.startsWith('forgejo') === true)
  const mod = $derived(forgejo ? 'forgejo' : 'github')
  const ids = $derived(cardAccounts(cardId, mod))
  const s = $derived(forgejo ? forgejoView(ids) : prsView(ids))
  const bad = (p: PullRequest): boolean =>
    p.checks === 'FAILURE' || p.checks === 'ERROR' || p.mergeable === 'CONFLICTING' || p.reviewDecision === 'CHANGES_REQUESTED'
  const str = (k: string, d: string): string => layout.config<string>(cardId, k) || d
  const open = $derived(prFilter(s.data?.mine ?? [], { repos: layout.list(cardId, 'repos'), authors: [], draft: str('draft', 'all'), checks: str('checks', 'any'), search: str('search', '') }))
  const toFix = $derived(open.filter(bad).length)
  const ready = $derived(open.filter((p) => p.mergeState === 'CLEAN' && !p.isDraft).length)
  const pending = $derived(open.filter((p) => p.pendingComments).length)
  const auto = $derived(open.filter((p) => p.autoMerge).length)
</script>

<Panel title="{layout.heading(cardId, forgejo ? 'Mie PR (Forgejo)' : 'Mie PR')}{s.data ? ` (${open.length})` : ''}{toFix ? ` · ${toFix} da sistemare` : ''}{pending ? ` · ${pending} con commenti` : ''}{ready ? ` · ${ready} pronte al merge` : ''}{auto ? ` · ${auto} automerge` : ''}{s.data?.mergedToday ? ` · ${s.data.mergedToday} mergiat${s.data.mergedToday === 1 ? 'a' : 'e'} oggi` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if s.data}<PrList prs={open} module={mod} showAccount={ids.length > 1} />{/if}
</Panel>
