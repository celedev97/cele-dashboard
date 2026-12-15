import type { JiraIssue } from '../../shared/types'
import { getCredential, optionalCredential } from '../credentials'

/** Lunedi' di questa settimana (ora locale) come YYYY-MM-DD, per le clausole JQL sullo storico. */
function mondayIso(): string {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface Ctx {
  base: string
  headers: Record<string, string>
}

/** Esegue una ricerca JQL seguendo la paginazione (max 5 pagine da 100). */
async function search(ctx: Ctx, jql: string, fields: string[]): Promise<any[]> {
  const out: any[] = []
  let nextPageToken: string | undefined
  for (let page = 0; page < 5; page++) {
    const res = await fetch(`${ctx.base}/rest/api/3/search/jql`, {
      method: 'POST',
      headers: ctx.headers,
      body: JSON.stringify({ jql, maxResults: 100, fields, ...(nextPageToken ? { nextPageToken } : {}) })
    })
    if (!res.ok) throw new Error(`Jira ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const json = (await res.json()) as { issues: any[]; nextPageToken?: string }
    out.push(...json.issues)
    if (!json.nextPageToken) break
    nextPageToken = json.nextPageToken
  }
  return out
}

export async function fetchJiraIssues(account: string): Promise<JiraIssue[]> {
  const base = getCredential('jira', 'baseUrl', account).replace(/\/$/, '')
  const auth = Buffer.from(`${getCredential('jira', 'email', account)}:${getCredential('jira', 'token', account)}`).toString('base64')
  const ctx: Ctx = { base, headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json', Accept: 'application/json' } }
  const monday = mondayIso()

  // Oltre alle issue aperte servono quelle con un cambio di stato questa settimana (anche chiuse), per le viste "fatto".
  const jql = optionalCredential('jira', 'jql', account) || `assignee = currentUser() AND (statusCategory != Done OR status CHANGED AFTER "${monday}") ORDER BY updated DESC`
  const [issues, changed] = await Promise.all([
    search(ctx, jql, ['summary', 'status', 'priority', 'issuetype', 'project', 'parent']),
    search(ctx, `assignee = currentUser() AND status CHANGED AFTER "${monday}"`, ['summary'])
  ])
  const changedKeys = new Set(changed.map((i) => i.key as string))

  // il parent e' un'epica solo se il suo tipo e' di livello 1 (i sub-task hanno come parent una storia)
  const epicOf = (i: any): { epicKey?: string; epicName?: string } => {
    const p = i.fields.parent
    if (!p || p.fields?.issuetype?.hierarchyLevel !== 1) return {}
    return { epicKey: p.key, epicName: p.fields?.summary ?? p.key }
  }

  return issues.map((i) => ({
    ...epicOf(i),
    account,
    key: i.key,
    summary: i.fields.summary,
    status: i.fields.status?.name ?? '',
    statusCategory: i.fields.status?.statusCategory?.key ?? '',
    priority: i.fields.priority?.name ?? '',
    type: i.fields.issuetype?.name ?? '',
    project: i.fields.project?.key ?? '',
    url: `${base}/browse/${i.key}`,
    statusChangedThisWeek: changedKeys.has(i.key)
  }))
}
