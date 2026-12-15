export interface JiraIssue {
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
}

export interface TrelloList {
  id: string
  name: string
  pos: number
}

export interface TrelloBoard {
  id: string
  name: string
  url: string
  lists: TrelloList[]
  labels: TrelloLabel[]
  members: TrelloMember[]
}

export interface TrelloCard {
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
  me: { username: string; fullName: string }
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
  jira: () => Promise<Section<JiraIssue[]>>
  toggl: () => Promise<Section<TogglToday>>
  prs: () => Promise<Section<PullRequests>>
  forgejoPrs: () => Promise<Section<PullRequests>>
  trello: () => Promise<Section<TrelloData>>
  trelloChecklists: (cardId: string) => Promise<Section<TrelloChecklist[]>>
  trelloUpdateCard: (input: TrelloCardUpdate) => Promise<Section<null>>
  trelloCreateCard: (listId: string, name: string, memberId?: string) => Promise<Section<null>>
  trelloChecklistOp: (op: TrelloChecklistOp) => Promise<Section<TrelloChecklist[]>>
  openExternal: (url: string) => Promise<void>
  togglMeta: (force: boolean) => Promise<Section<TogglMeta>>
  togglCreate: (input: TogglCreateInput) => Promise<Section<TogglEntry>>
  togglUpdate: (input: TogglUpdateInput) => Promise<Section<TogglEntry>>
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
  openPrInClaude: (pr: ClaudePrRef) => Promise<Section<null>>
  openTrelloInClaude: (card: ClaudeTrelloRef) => Promise<Section<null>>
}

/** Credenziali di un modulo come le vede il renderer: i token non escono mai dal main, solo se sono impostati. */
export interface ModuleCredentials {
  /** valori dei campi non segreti */
  values: Record<string, string>
  /** per i campi segreti: impostato si/no */
  secretSet: Record<string, boolean>
}

export interface CredentialsInfo {
  modules: Record<string, ModuleCredentials>
  /** true = token cifrati con DPAPI, false = salvati in chiaro */
  encrypted: boolean
}

/** modulo -> campo -> valore. Per i campi segreti: undefined = invariato, null = rimuovi, stringa = nuovo valore. */
export type CredentialsInput = Record<string, Record<string, string | null | undefined>>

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
/** Una riga della dashboard: una card a tutta larghezza oppure due colonne di card */
export type LayoutSegment = { full: CardId } | { cols: [CardId[], CardId[]] }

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

export interface ClaudeIssueRef {
  /** se presenti sostituiscono template e cartella configurati (uso singolo) */
  template?: string
  folder?: string
  key: string
  summary: string
}
