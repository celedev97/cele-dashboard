import type { JiraIssue } from '../../shared/types'
import { requireEnv } from '../env'

const DEFAULT_JQL = 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC'

export async function fetchJiraIssues(): Promise<JiraIssue[]> {
  const base = requireEnv('JIRA_BASE_URL').replace(/\/$/, '')
  const auth = Buffer.from(`${requireEnv('JIRA_EMAIL')}:${requireEnv('JIRA_API_TOKEN')}`).toString('base64')
  const res = await fetch(`${base}/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      jql: process.env.JIRA_JQL || DEFAULT_JQL,
      maxResults: 100,
      fields: ['summary', 'status', 'priority', 'issuetype', 'project']
    })
  })
  if (!res.ok) throw new Error(`Jira ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const json = (await res.json()) as { issues: any[] }
  return json.issues.map((i) => ({
    key: i.key,
    summary: i.fields.summary,
    status: i.fields.status?.name ?? '',
    statusCategory: i.fields.status?.statusCategory?.key ?? '',
    priority: i.fields.priority?.name ?? '',
    type: i.fields.issuetype?.name ?? '',
    project: i.fields.project?.key ?? '',
    url: `${base}/browse/${i.key}`
  }))
}
