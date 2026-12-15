<script lang="ts">
  import { prs as s } from '../lib/store.svelte'
  import Panel from './Panel.svelte'
  import PrList from './PrList.svelte'
</script>

<Panel title="Review richieste a me{s.data ? ` (${s.data.reviewRequested.length})` : ''}" loading={s.loading} error={s.error} onrefresh={s.refresh}>
  {#if s.data}<PrList prs={s.data.reviewRequested} showAuthor />{/if}
</Panel>
