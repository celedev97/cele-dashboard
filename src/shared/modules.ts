/**
 * Registro dei moduli (integrazioni): dati puri, condivisi da main e renderer.
 *
 * Un modulo dichiara le credenziali che gli servono (la tab Credenziali delle impostazioni
 * e' generata da qui) e i tipi di card che offre (il menu "Aggiungi card" e' generato da qui).
 * Per aggiungerne uno (es. Trello, Forgejo):
 *  1. una voce in MODULES (campi credenziali + tipi di card);
 *  2. servizio di rete in src/main/services/<modulo>.ts + handler IPC (main/index.ts, preload, DashboardApi);
 *  3. componenti delle card e voce in src/renderer/src/modules/cards.ts.
 */
import type { CardInstance, LayoutSegment } from './types'

export interface ModuleField {
  key: string
  label: string
  /** token/password: cifrato a riposo e mai mandato al renderer */
  secret?: boolean
  placeholder?: string
  hint?: string
  /** campo facoltativo (non blocca il modulo se vuoto) */
  optional?: boolean
  /** variabile del .env usata come ripiego/migrazione */
  env?: string
}

/** Campo di configurazione di una card (il dialogo dell'icona ⚙ e' generato da qui). */
export interface ConfigField {
  key: string
  label: string
  /** text: stringa; list: una voce per riga (string[]); jiraViews: scelta tra le viste Jira (string[] di id); select: una opzione */
  kind: 'text' | 'list' | 'jiraViews' | 'select' | 'accounts'
  /** accounts: una sola scelta invece di piu' spunte */
  single?: boolean
  /** solo per select: la prima opzione e' il default */
  options?: Array<{ value: string; label: string }>
  hint?: string
  placeholder?: string
}

export interface CardTypeManifest {
  configFields?: ConfigField[],
  /** "<modulo>.<nome>", unico */
  type: string
  name: string
  description: string
  /** nuove card di questo tipo nascono a tutta larghezza */
  wide?: boolean
}

export interface ModuleManifest {
  id: string
  name: string
  icon: string
  description: string
  fields: ModuleField[]
  cards: CardTypeManifest[]
}

const TITLE: ConfigField = { key: 'title', label: 'Titolo', kind: 'text', hint: 'Vuoto = titolo standard.' }
/** Account del modulo mostrati da questa card (nessuno = tutti; se un solo account esiste il campo non compare). */
const ACCOUNTS: ConfigField = { key: 'accounts', label: 'Account', kind: 'accounts', hint: 'Nessuno spuntato = tutti.' }
const REPOS: ConfigField = { key: 'repos', label: 'Solo questi repository', kind: 'list', placeholder: 'zupit-it/waterjade-forge', hint: 'Uno per riga (owner/repo, o solo il nome). Vuoto = tutti.' }

const TRELLO_FIELDS: ConfigField[] = [
  TITLE,
  ACCOUNTS,
  { key: 'who', label: 'Assegnate a', kind: 'select', options: [{ value: 'me', label: 'Me' }, { value: 'all', label: 'Chiunque' }, { value: 'unassigned', label: 'Nessuno (non assegnate)' }, { value: 'people', label: 'Queste persone' }] },
  { key: 'people', label: 'Persone', kind: 'list', placeholder: 'username o nome', hint: 'Solo con "Queste persone". Uno per riga; "me" = tu.' },
  { key: 'boards', label: 'Solo queste board', kind: 'list', placeholder: 'nome della board', hint: 'Uno per riga. Vuoto = tutte.' },
  { key: 'lists', label: 'Solo queste liste', kind: 'list', placeholder: 'In corso', hint: 'Per nome. Vuoto = tutte.' },
  { key: 'excludeLists', label: 'Escludi queste liste', kind: 'list', placeholder: 'Fatto', hint: 'Per nome.' },
  { key: 'labels', label: 'Solo queste etichette', kind: 'list', placeholder: 'bug', hint: 'Nome o colore; basta che la card ne abbia una.' },
  { key: 'due', label: 'Scadenza', kind: 'select', options: [{ value: 'any', label: 'Qualsiasi' }, { value: 'overdue', label: 'Scadute' }, { value: 'week', label: 'Entro 7 giorni (e scadute)' }, { value: 'has', label: 'Con scadenza' }, { value: 'none', label: 'Senza scadenza' }] },
  { key: 'search', label: 'Il titolo contiene', kind: 'text' },
  { key: 'view', label: 'Visualizzazione', kind: 'select', options: [{ value: 'kanban', label: 'Kanban (colonne)' }, { value: 'list', label: 'Lista' }] },
  { key: 'groupBy', label: 'Raggruppa per', kind: 'select', options: [{ value: 'list', label: 'Lista' }, { value: 'board', label: 'Board' }, { value: 'none', label: 'Niente' }] }
]
const PR_DRAFT: ConfigField = { key: 'draft', label: 'Draft', kind: 'select', options: [{ value: 'all', label: 'Mostra tutte' }, { value: 'hide', label: 'Nascondi i draft' }, { value: 'only', label: 'Solo i draft' }] }
const PR_CHECKS: ConfigField = { key: 'checks', label: 'CI', kind: 'select', options: [{ value: 'any', label: 'Qualsiasi' }, { value: 'failing', label: 'Solo rosse o con conflitti' }, { value: 'running', label: 'Solo in corso' }, { value: 'passing', label: 'Solo verdi' }, { value: 'ready', label: 'Solo pronte al merge' }] }
const PR_SEARCH: ConfigField = { key: 'search', label: 'Il titolo contiene', kind: 'text', placeholder: 'MGWD-', hint: 'Senza distinzione di maiuscole.' }
const PR_AUTHORS: ConfigField = { key: 'authors', label: 'Solo questi autori', kind: 'list', placeholder: 'login', hint: 'Uno per riga. Vuoto = tutti.' }
const PR_MINE = [TITLE, ACCOUNTS, REPOS, PR_DRAFT, PR_CHECKS, PR_SEARCH]
const PR_APPROVED: ConfigField = { key: 'approved', label: 'PR gia\' approvate', kind: 'select', options: [{ value: 'all', label: 'Mostra' }, { value: 'hide', label: 'Nascondi (review non necessaria)' }] }
const PR_REVIEW = [TITLE, ACCOUNTS, REPOS, PR_AUTHORS, PR_APPROVED, PR_DRAFT, PR_CHECKS, PR_SEARCH]

export const MODULES: ModuleManifest[] = [
  {
    id: 'jira',
    name: 'Jira',
    icon: '📋',
    description: 'Le tue issue. Il token si crea da id.atlassian.com > Sicurezza > Token API.',
    fields: [
      { key: 'baseUrl', label: 'URL di Jira', placeholder: 'https://tuaazienda.atlassian.net', env: 'JIRA_BASE_URL' },
      { key: 'email', label: "Email dell'account", placeholder: 'nome.cognome@azienda.it', env: 'JIRA_EMAIL' },
      { key: 'token', label: 'Token API', secret: true, env: 'JIRA_API_TOKEN' },
      { key: 'jql', label: 'JQL personalizzata', optional: true, placeholder: 'vuota = tue issue aperte + con cambio di stato questa settimana', env: 'JIRA_JQL' }
    ],
    cards: [{ type: 'jira.issues', name: 'Issue Jira', description: 'Le tue issue con le viste (preset di filtri) scelte in testa alla card.', configFields: [TITLE, ACCOUNTS, { key: 'viewIds', label: 'Viste mostrate', kind: 'jiraViews', hint: 'Nessuna spuntata = tutte. Le viste si creano in Impostazioni > Viste Jira.' },
      { key: 'showEpic', label: 'Epica', kind: 'select', options: [{ value: 'no', label: 'Non mostrare' }, { value: 'yes', label: 'Mostra il nome dell\'epica' }] },
      { key: 'groupEpic', label: 'Raggruppa per epica', kind: 'select', hint: 'Solo con l\'epica mostrata.', options: [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Si' }] }] },
    { type: 'jira.board', name: 'Kanban Jira', description: 'Le stesse issue e viste della card a lista, in colonne per stato. Trascinando una issue in un\'altra colonna ne cambi lo stato.', wide: true, configFields: [TITLE, ACCOUNTS, { key: 'viewIds', label: 'Viste mostrate', kind: 'jiraViews', hint: 'Nessuna spuntata = tutte. Le viste si creano in Impostazioni > Viste Jira.' },
      { key: 'showEpic', label: 'Epica', kind: 'select', options: [{ value: 'no', label: 'Non mostrare' }, { value: 'yes', label: 'Mostra il nome dell\'epica' }] }] }]
  },
  {
    id: 'github',
    name: 'GitHub',
    icon: '🐙',
    description: 'Usa gli account della CLI `gh` gia\' autenticati sul computer (gh auth login, uno per account): nessuna credenziale da inserire qui. Quali account mostrare lo scegli in ogni card.',
    fields: [],
    cards: [
      { type: 'github.prMine', name: 'Mie PR', description: 'Le tue PR aperte: stack, CI, automerge, pronte al merge.', configFields: PR_MINE },
      { type: 'github.prReview', name: 'Review richieste a me', description: 'PR in attesa della tua review (escluse quelle disiscritte).', configFields: PR_REVIEW }
    ]
  },
  {
    id: 'forgejo',
    name: 'Forgejo',
    icon: '🦊',
    description: 'PR su un\'istanza Forgejo (in alternativa a GitHub). Il token si crea in Impostazioni > Applicazioni > Token di accesso (permessi: repository e issue in lettura).',
    fields: [
      { key: 'baseUrl', label: 'URL di Forgejo', placeholder: 'https://git.tuaazienda.it', env: 'FORGEJO_BASE_URL' },
      { key: 'token', label: 'Token di accesso', secret: true, env: 'FORGEJO_TOKEN' }
    ],
    cards: [
      { type: 'forgejo.prMine', name: 'Mie PR (Forgejo)', description: 'Le tue PR aperte su Forgejo, con CI, conflitti e review.', configFields: PR_MINE },
      { type: 'forgejo.prReview', name: 'Review richieste a me (Forgejo)', description: 'PR Forgejo in attesa della tua review.', configFields: PR_REVIEW }
    ]
  },
  {
    id: 'trello',
    name: 'Trello',
    icon: '🗂',
    description: 'API key e token si ottengono da trello.com/power-ups/admin (crea un Power-Up, poi "Generate a new API key" e il link Token).',
    fields: [
      { key: 'apiKey', label: 'API key', placeholder: 'chiave del Power-Up' },
      { key: 'token', label: 'Token', secret: true, env: 'TRELLO_TOKEN' }
    ],
    cards: [{ type: 'trello.cards', name: 'Card Trello', description: 'Le card delle tue board, filtrabili per persona, board, lista, etichetta e scadenza. Ne puoi aggiungere piu\' di una, ognuna con i suoi filtri.', configFields: TRELLO_FIELDS }]
  },
  {
    id: 'toggl',
    name: 'Toggl',
    icon: '⏱',
    description: 'Il token e\' in Toggl Track > Profile settings > API Token.',
    fields: [{ key: 'token', label: 'Token API', secret: true, env: 'TOGGL_API_TOKEN' }],
    cards: [{ type: 'toggl.timeline', name: 'Timeline Toggl', description: 'La giornata: entry, buchi, ore da togglare nella finestra scelta (default 6 ore tra le 8 e le 14). Ci trascini le storie Jira.', wide: true, configFields: [
      TITLE,
      { ...ACCOUNTS, single: true, hint: 'Toggl usa un solo account per card.' },
      { key: 'mode', label: 'Layout', kind: 'select', options: [{ value: 'toggle', label: 'Barra che si espande (clic sulla riga)' }, { value: 'expanded', label: 'Sempre vista verticale' }, { value: 'compact', label: 'Sempre barra compatta' }] },
      { key: 'stats', label: 'Recap a destra', kind: 'select', options: [{ value: 'all', label: 'Mostra' }, { value: 'none', label: 'Nascondi tutto' }], hint: 'Nascondendolo la vista verticale resta stretta: comoda per metterla di lato ad altre card.' },
      { key: 'statDay', label: 'Recap: scheda Giornata', kind: 'select', options: [{ value: 'show', label: 'Mostra' }, { value: 'hide', label: 'Nascondi' }] },
      { key: 'statProject', label: 'Recap: scheda Per progetto', kind: 'select', options: [{ value: 'show', label: 'Mostra' }, { value: 'hide', label: 'Nascondi' }] },
      { key: 'statStory', label: 'Recap: scheda Per storia', kind: 'select', options: [{ value: 'show', label: 'Mostra' }, { value: 'hide', label: 'Nascondi' }] },
      { key: 'statGaps', label: 'Recap: scheda Buchi non togglati', kind: 'select', options: [{ value: 'show', label: 'Mostra' }, { value: 'hide', label: 'Nascondi' }] },
      { key: 'zoom', label: 'Zoom vista verticale', kind: 'select', options: [{ value: 'last', label: 'Ricorda l\'ultimo usato' }, { value: '80', label: 'Compatto (80 px/ora)' }, { value: '110', label: 'Normale (110 px/ora)' }, { value: '140', label: 'Largo (140 px/ora)' }, { value: '180', label: 'Molto largo (180 px/ora)' }] },
      { key: 'startHour', label: 'Inizio giornata (ora)', kind: 'text', placeholder: '8', hint: 'Ora intera 0-22. Vuoto = 8.' },
      { key: 'endHour', label: 'Fine giornata (ora)', kind: 'text', placeholder: '14', hint: 'Ora intera dopo l\'inizio, fino a 24. Vuoto = 14.' },
      { key: 'targetHours', label: 'Ore da togglare', kind: 'text', placeholder: '6', hint: 'Anche decimali (es. 7.5). Vuoto = 6.' }
    ] }]
  }
]

export const cardType = (type: string): CardTypeManifest | undefined => MODULES.flatMap((m) => m.cards).find((c) => c.type === type)
export const moduleOfCard = (type: string): ModuleManifest | undefined => MODULES.find((m) => m.cards.some((c) => c.type === type))

/** Card della dashboard di default (gli id coincidono con quelli delle vecchie versioni, cosi' il layout salvato resta valido). */
export const DEFAULT_CARDS: CardInstance[] = [
  { id: 'toggl', type: 'toggl.timeline', config: {} },
  { id: 'jira', type: 'jira.issues', config: {} },
  { id: 'prMine', type: 'github.prMine', config: {} },
  { id: 'prReview', type: 'github.prReview', config: {} }
]
export const DEFAULT_LAYOUT: LayoutSegment[] = [{ full: 'toggl' }, { cols: [['jira', 'prReview'], ['prMine']] }]
