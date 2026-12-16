<script lang="ts">
  let { cardId = '' }: { cardId?: string } = $props()
  import { layout } from '../lib/layout.svelte'
  import { prFilter } from '../lib/repos'
  import { prsView, forgejoView } from '../lib/store.svelte'
  import { cardAccounts } from '../lib/accounts.svelte'
  import Panel from './Panel.svelte'
  import PrList from './PrList.svelte'
  const forgejo = $derived(layout.card(cardId)?.type.startsWith('forgejo') === true)
  const mod = $derived(forgejo ? 'forgejo' : 'github')
  const ids = $derived(cardAccounts(cardId, mod))
  const s = $derived(forgejo ? forgejoView(ids) : prsView(ids))
  const str = (k: string, d: string): string => layout.config<string>(cardId, k) || d
  const list = $derived(prFilter(s.data?.reviewRequested ?? [], { repos: layout.list(cardId, 'repos'), authors: layout.list(cardId, 'authors'), draft: str('draft', 'all'), approved: str('approved', 'all'), checks: str('checks', 'any'), search: str('search', '') }))
</script>

<Panel title="{layout.heading(cardId, forgejo ? 'Review richieste a me (Forgejo)' : 'Review richieste a me')}{s.data ? ` (${list.length})` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if s.data}<PrList prs={list} showAuthor module={mod} showAccount={ids.length > 1} />{/if}
</Panel>
