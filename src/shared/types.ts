/** Account di un modulo (es. un login GitHub, un'istanza Jira). `default` = quello delle vecchie versioni. */
export interface Account {
  id: string
  name: string
}
/** Account noti per modulo: GitHub dalla CLI gh, gli altri dalle credenziali salvate. */
export type AccountsInfo = Record<string, Account[]>

export interface JiraIssue {
  /** account da cui arriva (serve a distinguere quando una card ne mostra piu' di uno) */
  account?: string
  key: string
  summary: string
  status: string
  statusCategory: string
  priority: string
  type: string
  project: string
  url: string
  /** epica di appartenenza (parent di livello epica), se c'e' */
  epicKey?: string
  epicName?: string
  /** true se lo stato e' cambiato da lunedi' di questa settimana */
  statusChangedThisWeek: boolean
}

/** Transizione di stato disponibile per una issue Jira. */
export interface JiraTransition {
  id: string
  name: string
  /** stato di arrivo */
  to: string
  toCategory: string
}

export interface TogglEntry {
  id: number
  description: string
  seconds: number
  running: boolean
  /** epoch ms */
  startMs: number
  /** epoch ms, null se il timer e' in corso */
  stopMs: number | null
  workspaceId: number
  projectId: number | null
  tagIds: number[]
  tagNames: string[]
}

export interface TogglProject {
  id: number
  name: string
  color: string
  billable: boolean
  workspaceId: number
}

export interface TogglTag {
  id: number
  name: string
  workspaceId: number
}

export interface TogglMeta {
  workspaceId: number
  projects: TogglProject[]
  tags: TogglTag[]
}

export interface TogglCreateInput {
  description: string
  startMs: number
  stopMs: number
  projectId: number | null
  tagIds: number[]
}

export interface TogglUpdateInput {
  id: number
  workspaceId: number
  description: string
  startMs: number
  /** null = timer in corso */
  stopMs: number | null
  projectId: number | null
  tagIds: number[]
  /** da passare solo quando cambia il progetto */
  billable?: boolean
}

export interface TogglToday {
  totalSeconds: number
  runningEntry: TogglEntry | null
  entries: TogglEntry[]
}

export interface PullRequest {
  account?: string
  number: number
  title: string
  url: string
  repo: string
  isDraft: boolean
  /** stato mostrato: aperta o draft */
  state: 'OPEN' | 'DRAFT'
  reviewDecision: string | null
  checks: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'ERROR' | 'NONE'
  mergeable: string
  updatedAt: string
  author: string
  /** automerge attivo (GitHub la mergia da sola quando i requisiti sono soddisfatti) */
  autoMerge: boolean
  /** branch di partenza e di destinazione: servono a riconoscere le PR in stack */
  headRef: string
  baseRef: string
  /** CLEAN = tutti i requisiti soddisfatti, pronta al merge */
  mergeState: string
  /** commenti di altri dopo il mio ultimo commento, senza mia risposta ne' reaction (solo GitHub) */
  pendingComments?: number
}

export interface PullRequests {
  /** quante mie PR sono state mergiate oggi (solo il numero: non sono piu' da fare) */
  mergedToday: number
  mine: PullRequest[]
  reviewRequested: PullRequest[]
}

export interface TrelloLabel {
  id: string
  name: string
  color: string
}

export interface TrelloMember {
  id: string
  username: string
  fullName: string
  /** URL base dell'avatar (aggiungere /50.png), vuoto se senza immagine */
  avatar?: string
}

export interface TrelloList {
  id: string
  name: string
  pos: number
}

export interface TrelloBoard {
  account?: string
  id: string
  name: string
  url: string
  lists: TrelloList[]
  labels: TrelloLabel[]
  members: TrelloMember[]
}

export interface TrelloCard {
  account?: string
  id: string
  name: string
  desc: string
  url: string
  board: string
  boardId: string
  list: string
  listId: string
  /** posizione della lista nella board, per ordinare i gruppi */
  listPos: number
  /** posizione della card nella lista */
  pos: number
  labels: TrelloLabel[]
  /** username Trello dei membri assegnati */
  members: string[]
  /** nomi completi, nello stesso ordine di members */
  memberNames: string[]
  memberIds: string[]
  /** ISO, null se senza scadenza */
  due: string | null
  dueComplete: boolean
  updatedAt: string
  checkTotal: number
  checkDone: number
}

export interface TrelloData {
  account?: string
  me: { username: string; fullName: string }
  /** l'utente di ogni account (con piu' account "me" dipende dalla card) */
  mes?: Record<string, { username: string; fullName: string }>
  boards: TrelloBoard[]
  cards: TrelloCard[]
}

export interface TrelloCheckItem {
  id: string
  name: string
  done: boolean
}

export interface TrelloChecklist {
  id: string
  name: string
  items: TrelloCheckItem[]
}

/** Modifica di una card: solo i campi presenti cambiano (due: null = toglie la scadenza). Cambiando board servono idBoard e idList. */
export interface TrelloCardUpdate {
  id: string
  name?: string
  desc?: string
  idList?: string
  idBoard?: string
  /** posizione nella lista `idList`; assente = in fondo */
  pos?: number
  due?: string | null
  dueComplete?: boolean
  idLabels?: string[]
  idMembers?: string[]
}

export type TrelloChecklistOp =
  | { kind: 'toggleItem'; cardId: string; itemId: string; done: boolean }
  | { kind: 'addItem'; cardId: string; checklistId: string; name: string }
  | { kind: 'deleteItem'; cardId: string; checklistId: string; itemId: string }
  | { kind: 'addList'; cardId: string; name: string }
  | { kind: 'deleteList'; cardId: string; checklistId: string }

export interface UpdateInfo {
  /** false = build di sviluppo: niente controllo */
  packaged: boolean
  current: string
  /** tag dell'ultima release (vuoto se non ce ne sono) */
  latest: string
  available: boolean
  /** pagina della release */
  url: string
  notes: string
  /** installer per questo sistema, se la release ne ha uno */
  assetName: string | null
}

/** Risultato di una sezione: dati oppure errore (una sezione che fallisce non blocca le altre). */
export type Section<T> = { ok: true; data: T } | { ok: false; error: string }

export interface DashboardApi {
  /** account per modulo (quelli di GitHub dalla CLI gh) */
  accounts: () => Promise<AccountsInfo>
  jira: (account: string) => Promise<Section<JiraIssue[]>>
  jiraTransitions: (account: string, key: string) => Promise<Section<JiraTransition[]>>
  jiraTransition: (account: string, key: string, transitionId: string) => Promise<Section<null>>
  toggl: (account: string) => Promise<Section<TogglToday>>
  prs: (account: string) => Promise<Section<PullRequests>>
  forgejoPrs: (account: string) => Promise<Section<PullRequests>>
  trello: (account: string) => Promise<Section<TrelloData>>
  trelloChecklists: (account: string, cardId: string) => Promise<Section<TrelloChecklist[]>>
  trelloUpdateCard: (account: string, input: TrelloCardUpdate) => Promise<Section<null>>
  trelloCreateCard: (account: string, listId: string, name: string, memberId?: string) => Promise<Section<null>>
  trelloChecklistOp: (account: string, op: TrelloChecklistOp) => Promise<Section<TrelloChecklist[]>>
  openExternal: (url: string) => Promise<void>
  togglMeta: (account: string, force: boolean) => Promise<Section<TogglMeta>>
  togglCreate: (account: string, input: TogglCreateInput) => Promise<Section<TogglEntry>>
  togglUpdate: (account: string, input: TogglUpdateInput) => Promise<Section<TogglEntry>>
  getSettings: () => Promise<Settings>
  saveSettings: (settings: Settings) => Promise<Section<Settings>>
  getCredentials: () => Promise<CredentialsInfo>
  saveCredentials: (c: CredentialsInput) => Promise<Section<CredentialsInfo>>
  exportBackup: (pass: string, withSettings: boolean) => Promise<Section<string | null>>
  importBackup: (pass: string) => Promise<Section<{ credentials: boolean; settings: boolean } | null>>
  /** versione installata ('dev' nelle build di sviluppo) */
  appVersion: () => Promise<string>
  checkUpdate: () => Promise<Section<UpdateInfo>>
  installUpdate: () => Promise<Section<null>>
  onUpdateProgress: (cb: (percent: number) => void) => () => void
  pickFolder: () => Promise<string | null>
  openInClaude: (issue: ClaudeIssueRef) => Promise<Section<null>>
  openMultiInClaude: (ref: ClaudeMultiRef) => Promise<Section<null>>
  openPrInClaude: (pr: ClaudePrRef) => Promise<Section<null>>
  openTrelloInClaude: (card: ClaudeTrelloRef) => Promise<Section<null>>
  openTrelloMultiInClaude: (ref: ClaudeTrelloMultiRef) => Promise<Section<null>>
}

/** Credenziali di un account come le vede il renderer: i token non escono mai dal main, solo se sono impostati. */
export interface ModuleCredentials {
  id: string
  /** nome scelto dall'utente per distinguere gli account */
  name: string
  /** valori dei campi non segreti */
  values: Record<string, string>
  /** per i campi segreti: impostato si/no */
  secretSet: Record<string, boolean>
}

export interface CredentialsInfo {
  /** modulo -> i suoi account (il primo e' sempre `default`); GitHub non ha credenziali: i suoi account sono quelli della CLI gh */
  modules: Record<string, ModuleCredentials[]>
  /** true = token cifrati con DPAPI, false = salvati in chiaro */
  encrypted: boolean
}

/**
 * modulo -> account -> campo -> valore (`_name` = nome dell'account). Per i campi segreti: undefined = invariato, null = rimuovi,
 * stringa = nuovo valore. Un account a `null` viene eliminato; un id nuovo crea l'account.
 */
export type CredentialsInput = Record<string, Record<string, Record<string, string | null | undefined> | null>>

/** Regola per progetto Jira (prefisso della chiave, es. MGWD). Campo vuoto = usa il default. */
export interface ProjectRule {
  key: string
  folder: string
  prompt: string
  /** template per le PR (il progetto si ricava dalla chiave Jira nel titolo) */
  prPrompt: string
}

/** Regola per board Trello (nome della board). Campo vuoto = usa il default. */
export interface TrelloRule {
  board: string
  folder: string
  prompt: string
}

export interface ClaudeSettings {
  /** Placeholder: {title} {url} {desc} {board} {list} {labels} {due} {checklist} */
  trelloPrompt: string
  trelloRules: TrelloRule[]
  defaultFolder: string
  /** Placeholder: {key} {url} {summary} */
  defaultPrompt: string
  /** Placeholder: {key} (puo' essere vuoto) {url} {title} {number} {repo} */
  defaultPrPrompt: string
  /** Selezione di piu' storie. Placeholder: {keys} (separate da spazio) {stories} (una riga per storia, formato multiLine) {count} */
  multiPrompt: string
  /** Formato di una riga di {stories}. Placeholder: {key} {summary} {url} */
  multiLine: string
  /** Cartella per l'avvio multiplo; vuota = cartella di default */
  multiFolder: string
  /** Selezione di piu' card Trello. Placeholder: {count} {cards} (una riga per card, formato trelloMultiLine) {urls} */
  trelloMultiPrompt: string
  /** Formato di una riga di {cards}. Placeholder: {title} {url} {board} {list} */
  trelloMultiLine: string
  trelloMultiFolder: string
  projects: ProjectRule[]
}

/** Vista Jira (preset di filtri mostrato nella sidebar). */
export interface JiraView {
  id: string
  name: string
  /** exclude: nasconde gli stati elencati; include: mostra solo quelli elencati (lista vuota = tutti) */
  mode: 'exclude' | 'include'
  statuses: string[]
  /** mostra solo issue con un cambio di stato questa settimana */
  changedThisWeek: boolean
  /** emoji mostrata nella sidebar (soprattutto da collassata); vuota = iniziale del nome */
  icon: string
  /** vuoto = tutti i progetti */
  projects: string[]
}

export interface TogglSettings {
  /** prefisso chiave Jira (es. MGWD) -> id progetto Toggl */
  projectByJiraKey: Record<string, number>
  /** durata della entry creata col drag&drop da Jira */
  defaultMinutes: number
}

/** Istanza di card sulla dashboard: ce ne possono essere piu' dello stesso tipo, ognuna con la sua config. */
export interface CardInstance {
  id: string
  /** tipo dichiarato da un modulo (shared/modules.ts), es. "jira.issues" */
  type: string
  config: Record<string, unknown>
}
export type CardId = string
/** Una riga della dashboard: una card a tutta larghezza oppure N colonne (affiancate, larghezza uguale) di card impilate */
export type LayoutSegment = { full: CardId } | { cols: CardId[][] }

/** Una dashboard: nome, icona e disposizione delle sue card (le card stanno in Settings.cards, ognuna in una sola dashboard). */
export interface DashboardDef {
  id: string
  name: string
  icon: string
  layout: LayoutSegment[]
}

export interface UpdateSettings {
  /** controlla le release all'avvio */
  auto: boolean
  /** tag che l'utente ha scelto di saltare */
  ignored: string
}

export interface Settings {
  /** modulo -> attivo (assente = attivo). Un modulo spento non scarica dati e le sue card sono segnaposto. */
  modules: Record<string, boolean>
  cards: CardInstance[]
  /** almeno una, sempre */
  dashboards: DashboardDef[]
  updates: UpdateSettings
  toggl: TogglSettings
  claude: ClaudeSettings
  jiraViews: JiraView[]
}

export interface ClaudePrRef {
  /** se presenti sostituiscono template e cartella configurati (uso singolo) */
  template?: string
  folder?: string
  url: string
  title: string
  number: number
  repo: string
}

export interface ClaudeTrelloRef {
  /** account Trello della card (assente = principale) */
  account?: string
  /** id della card: serve a leggere le checklist per il placeholder {checklist} */
  id: string
  /** se presenti sostituiscono template e cartella configurati (uso singolo) */
  template?: string
  folder?: string
  title: string
  url: string
  desc: string
  board: string
  list: string
  labels: string[]
  due: string | null
}

/** Avvio di Claude su piu' storie selezionate (anche di progetti diversi). */
export interface ClaudeMultiRef {
  issues: { key: string; summary: string }[]
  /** se presenti sostituiscono template, formato riga e cartella configurati (uso singolo) */
  template?: string
  line?: string
  folder?: string
}

/** Avvio di Claude su piu' card Trello selezionate. */
export interface ClaudeTrelloMultiRef {
  cards: { title: string; url: string; board: string; list: string }[]
  template?: string
  line?: string
  folder?: string
}

export interface ClaudeIssueRef {
  /** se presenti sostituiscono template e cartella configurati (uso singolo) */
  template?: string
  folder?: string
  key: string
  summary: string
}
