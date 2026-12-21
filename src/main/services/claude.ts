import { shell } from 'electron'
import type { ClaudeIssueRef, ClaudeMultiRef, ClaudePrRef, ClaudeTrelloMultiRef, ClaudeTrelloRef } from '../../shared/types'
import { getCredential } from '../credentials'
import { loadSettings } from '../settings'
import { trelloChecklists } from './trello'

const KEY_RE = /^([A-Z][A-Z0-9_]*)-\d+$/

/**
 * Apre Claude Desktop su una nuova sessione Code con prompt precompilato (NON inviato:
 * lo invia l'utente) e, se configurata, la cartella di lavoro (l'app chiede conferma).
 */
export async function openInClaude(issue: ClaudeIssueRef): Promise<void> {
  const m = KEY_RE.exec(issue.key)
  if (!m) throw new Error(`Chiave Jira non valida: ${issue.key}`)
  const { claude } = loadSettings()
  const rule = claude.projects.find((p) => p.key === m[1])
  const url = `${getCredential('jira', 'baseUrl').replace(/\/$/, '')}/browse/${issue.key}`
  const template = issue.template?.trim() || rule?.prompt.trim() || claude.defaultPrompt
  const prompt = template
    .replaceAll('{key}', issue.key)
    .replaceAll('{url}', url)
    .replaceAll('{summary}', String(issue.summary ?? '').slice(0, 300))
  const folder = issue.folder?.trim() || rule?.folder.trim() || claude.defaultFolder.trim()
  await launch(prompt, folder)
}

/**
 * Piu' storie in un'unica sessione (anche di progetti diversi, es. APCUP + APCPS): un solo template globale,
 * non quelli per progetto. Placeholder: {keys} {stories} {count}.
 */
export async function openMultiInClaude(ref: ClaudeMultiRef): Promise<void> {
  const issues = Array.isArray(ref.issues) ? ref.issues : []
  if (!issues.length) throw new Error('Nessuna storia selezionata')
  if (issues.length > 50) throw new Error('Troppe storie selezionate (massimo 50)')
  for (const i of issues) if (!KEY_RE.test(String(i?.key))) throw new Error(`Chiave Jira non valida: ${i?.key}`)
  const { claude } = loadSettings()
  const base = getCredential('jira', 'baseUrl').replace(/\/$/, '')
  const line = ref.line?.trim() || claude.multiLine
  const stories = issues
    .map((i) => line.replaceAll('{key}', i.key).replaceAll('{url}', `${base}/browse/${i.key}`).replaceAll('{summary}', String(i.summary ?? '').slice(0, 300)))
    .join('\n')
  const template = ref.template?.trim() || claude.multiPrompt
  const prompt = template
    .replaceAll('{keys}', issues.map((i) => i.key).join(' '))
    .replaceAll('{count}', String(issues.length))
    .replaceAll('{stories}', stories)
  await launch(prompt, ref.folder?.trim() || claude.multiFolder.trim() || claude.defaultFolder.trim())
}

const PR_KEY_RE = /\b([A-Z][A-Z0-9_]*)-\d+\b/

/**
 * Come openInClaude ma per una PR: la chiave Jira si legge dal titolo ("feat(MGWD-534): ..."),
 * il progetto e quindi template e cartella da quella; senza chiave valgono i default.
 */
export async function openPrInClaude(pr: ClaudePrRef): Promise<void> {
  if (!/^https:\/\//.test(String(pr.url))) throw new Error('URL della PR non valido')
  const title = String(pr.title ?? '')
  const m = PR_KEY_RE.exec(title)
  const { claude } = loadSettings()
  const rule = m ? claude.projects.find((p) => p.key === m[1]) : undefined
  const template = pr.template?.trim() || rule?.prPrompt.trim() || claude.defaultPrPrompt.trim() || '{url}'
  const prompt = template
    .replaceAll('{key}', m?.[0] ?? '')
    .replaceAll('{url}', pr.url)
    .replaceAll('{title}', title.slice(0, 300))
    .replaceAll('{number}', String(pr.number))
    .replaceAll('{repo}', String(pr.repo ?? ''))
  await launch(prompt, pr.folder?.trim() || rule?.folder.trim() || claude.defaultFolder.trim())
}

/** Come le altre ma per una card Trello: template e cartella dalla regola della board (per nome), altrimenti i default. */
export async function openTrelloInClaude(c: ClaudeTrelloRef): Promise<void> {
  if (!/^https:\/\//.test(String(c.url))) throw new Error('URL della card non valido')
  const { claude } = loadSettings()
  const board = String(c.board ?? '')
  const rule = claude.trelloRules.find((r) => r.board.toLowerCase() === board.toLowerCase())
  const template = c.template?.trim() || rule?.prompt.trim() || claude.trelloPrompt.trim() || '{url}'
  // le checklist non sono nei dati della dashboard: si leggono solo se il template le usa
  let checklist = ''
  if (template.includes('{checklist}') && /^[0-9a-f]{24}$/.test(String(c.id))) {
    const lists = await trelloChecklists(String(c.account || 'default'), c.id).catch(() => [])
    checklist = lists.map((l) => `${l.name}:\n${l.items.map((i) => `- [${i.done ? 'x' : ' '}] ${i.name}`).join('\n')}`).join('\n\n')
  }
  const prompt = template
    .replaceAll('{checklist}', checklist.slice(0, 4000))
    .replaceAll('{title}', String(c.title ?? '').slice(0, 300))
    .replaceAll('{url}', c.url)
    .replaceAll('{desc}', String(c.desc ?? '').slice(0, 4000))
    .replaceAll('{board}', board)
    .replaceAll('{list}', String(c.list ?? ''))
    .replaceAll('{labels}', (c.labels ?? []).join(', '))
    .replaceAll('{due}', c.due ? new Date(c.due).toLocaleString('it-IT') : '')
  await launch(prompt, c.folder?.trim() || rule?.folder.trim() || claude.defaultFolder.trim())
}

/** Piu' card Trello in un'unica sessione. Placeholder: {count} {cards} {urls}. */
export async function openTrelloMultiInClaude(ref: ClaudeTrelloMultiRef): Promise<void> {
  const cards = Array.isArray(ref.cards) ? ref.cards : []
  if (!cards.length) throw new Error('Nessuna card selezionata')
  if (cards.length > 50) throw new Error('Troppe card selezionate (massimo 50)')
  for (const c of cards) if (!/^https:\/\//.test(String(c?.url))) throw new Error('URL della card non valido')
  const { claude } = loadSettings()
  const line = ref.line?.trim() || claude.trelloMultiLine
  const list = cards
    .map((c) => line
      .replaceAll('{title}', String(c.title ?? '').slice(0, 300))
      .replaceAll('{url}', c.url)
      .replaceAll('{board}', String(c.board ?? ''))
      .replaceAll('{list}', String(c.list ?? '')))
    .join('\n')
  const prompt = (ref.template?.trim() || claude.trelloMultiPrompt)
    .replaceAll('{count}', String(cards.length))
    .replaceAll('{urls}', cards.map((c) => c.url).join(' '))
    .replaceAll('{cards}', list)
  await launch(prompt, ref.folder?.trim() || claude.trelloMultiFolder.trim() || claude.defaultFolder.trim())
}

async function launch(prompt: string, folder: string): Promise<void> {
  const qs = new URLSearchParams({ q: prompt })
  if (folder) qs.set('folder', folder)
  // URLSearchParams codifica gli spazi come '+': Claude vuole %20
  await shell.openExternal(`claude://code/new?${qs.toString().replaceAll('+', '%20')}`)
}
