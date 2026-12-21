import type { Component } from 'svelte'
import JiraPanel from '../components/JiraPanel.svelte'
import JiraBoard from '../components/JiraBoard.svelte'
import PrMinePanel from '../components/PrMinePanel.svelte'
import PrReviewPanel from '../components/PrReviewPanel.svelte'
import TrelloPanel from '../components/TrelloPanel.svelte'
import TogglBar from '../components/TogglBar.svelte'

/** Tipo di card (dichiarato in shared/modules.ts) -> componente. Ogni card riceve l'id della sua istanza. */
export const CARD_COMPONENTS: Record<string, Component<{ cardId: string }>> = {
  'jira.issues': JiraPanel as unknown as Component<{ cardId: string }>,
  'jira.board': JiraBoard as unknown as Component<{ cardId: string }>,
  'github.prMine': PrMinePanel as unknown as Component<{ cardId: string }>,
  'github.prReview': PrReviewPanel as unknown as Component<{ cardId: string }>,
  'forgejo.prMine': PrMinePanel as unknown as Component<{ cardId: string }>,
  'forgejo.prReview': PrReviewPanel as unknown as Component<{ cardId: string }>,
  'trello.cards': TrelloPanel as unknown as Component<{ cardId: string }>,
  'toggl.timeline': TogglBar as unknown as Component<{ cardId: string }>
}
