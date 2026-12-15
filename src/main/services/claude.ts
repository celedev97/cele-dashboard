import { shell } from 'electron'
import type { ClaudeIssueRef, ClaudePrRef } from '../../shared/types'
import { getCredential } from '../credentials'
import { loadSettings } from '../settings'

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

async function launch(prompt: string, folder: string): Promise<void> {
  const qs = new URLSearchParams({ q: prompt })
  if (folder) qs.set('folder', folder)
  // URLSearchParams codifica gli spazi come '+': Claude vuole %20
  await shell.openExternal(`claude://code/new?${qs.toString().replaceAll('+', '%20')}`)
}
