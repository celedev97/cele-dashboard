import { shell } from 'electron'
import type { ClaudeIssueRef } from '../../shared/types'
import { requireEnv } from '../env'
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
  const url = `${requireEnv('JIRA_BASE_URL').replace(/\/$/, '')}/browse/${issue.key}`
  const template = rule?.prompt.trim() || claude.defaultPrompt
  const prompt = template
    .replaceAll('{key}', issue.key)
    .replaceAll('{url}', url)
    .replaceAll('{summary}', String(issue.summary ?? '').slice(0, 300))
  const folder = rule?.folder.trim() || claude.defaultFolder.trim()

  const qs = new URLSearchParams({ q: prompt })
  if (folder) qs.set('folder', folder)
  // URLSearchParams codifica gli spazi come '+': Claude vuole %20
  await shell.openExternal(`claude://code/new?${qs.toString().replaceAll('+', '%20')}`)
}
