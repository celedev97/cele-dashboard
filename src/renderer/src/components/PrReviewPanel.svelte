<script lang="ts">
  let { cardId = '' }: { cardId?: string } = $props()
  import { layout } from '../lib/layout.svelte'
  import { prFilter } from '../lib/repos'
  import { prs as gh, forgejoPrs } from '../lib/store.svelte'
  import Panel from './Panel.svelte'
  import PrList from './PrList.svelte'
  const forgejo = $derived(layout.card(cardId)?.type.startsWith('forgejo') === true)
  const s = $derived(forgejo ? forgejoPrs : gh)
  const str = (k: string, d: string): string => layout.config<string>(cardId, k) || d
  const list = $derived(prFilter(s.data?.reviewRequested ?? [], { repos: layout.list(cardId, 'repos'), authors: layout.list(cardId, 'authors'), draft: str('draft', 'all'), checks: str('checks', 'any'), search: str('search', '') }))
</script>

<Panel title="{layout.heading(cardId, forgejo ? 'Review richieste a me (Forgejo)' : 'Review richieste a me')}{s.data ? ` (${list.length})` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if s.data}<PrList prs={list} showAuthor />{/if}
</Panel>
