import type { PullRequest, PullRequests } from '../../shared/types'
import { getCredential } from '../credentials'

interface Ctx {
  base: string
  headers: Record<string, string>
}

async function get<T>(ctx: Ctx, path: string): Promise<T> {
  const res = await fetch(`${ctx.base}/api/v1${path}`, { headers: ctx.headers })
  if (!res.ok) throw new Error(`Forgejo ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return (await res.json()) as T
}

const search = (ctx: Ctx, flags: string): Promise<any[]> => get<any[]>(ctx, `/repos/issues/search?type=pulls&limit=50&${flags}`)

/** Dettagli che la ricerca non da': branch, conflitti, CI, review. Errori parziali non bloccano la lista. */
async function detail(ctx: Ctx, issue: any, account: string): Promise<PullRequest> {
  const repo: string = issue.repository.full_name
  const n: number = issue.number
  const pr = await get<any>(ctx, `/repos/${repo}/pulls/${n}`).catch(() => null)
  const sha: string | undefined = pr?.head?.sha
  const [status, reviews] = await Promise.all([
    sha ? get<any>(ctx, `/repos/${repo}/commits/${sha}/status`).catch(() => null) : null,
    get<any[]>(ctx, `/repos/${repo}/pulls/${n}/reviews`).catch(() => [])
  ])
  const st: string = status?.state ?? ''
  const checks: PullRequest['checks'] = !status || !status.total_count && !(status.statuses?.length) ? 'NONE' : st === 'success' ? 'SUCCESS' : st === 'failure' ? 'FAILURE' : st === 'error' ? 'ERROR' : 'PENDING'
  // ultima review "decisiva" per persona
  const last = new Map<string, string>()
  for (const r of reviews ?? []) if (r.state === 'APPROVED' || r.state === 'REQUEST_CHANGES') last.set(r.user?.login ?? '', r.state)
  const states = [...last.values()]
  const reviewDecision = states.includes('REQUEST_CHANGES') ? 'CHANGES_REQUESTED' : states.includes('APPROVED') ? 'APPROVED' : null
  const isDraft = issue.pull_request?.draft === true || pr?.draft === true
  const mergeable = pr?.mergeable === false ? 'CONFLICTING' : pr?.mergeable === true ? 'MERGEABLE' : 'UNKNOWN'
  const clean = !isDraft && mergeable === 'MERGEABLE' && (checks === 'SUCCESS' || checks === 'NONE') && reviewDecision !== 'CHANGES_REQUESTED'
  return {
    account,
    number: n,
    title: issue.title,
    url: issue.html_url,
    repo,
    isDraft,
    state: isDraft ? 'DRAFT' : 'OPEN',
    reviewDecision,
    checks,
    mergeable,
    updatedAt: issue.updated_at,
    author: issue.user?.login ?? '',
    autoMerge: false,
    headRef: pr?.head?.ref ?? '',
    baseRef: pr?.base?.ref ?? '',
    mergeState: clean ? 'CLEAN' : ''
  }
}

export async function fetchForgejoPrs(account: string): Promise<PullRequests> {
  const base = getCredential('forgejo', 'baseUrl', account).replace(/\/$/, '')
  const ctx: Ctx = { base, headers: { Authorization: `token ${getCredential('forgejo', 'token', account)}`, Accept: 'application/json' } }
  const today = new Date().toISOString().slice(0, 10)
  const [mine, review, closed] = await Promise.all([
    search(ctx, 'state=open&created=true'),
    search(ctx, 'state=open&review_requested=true'),
    search(ctx, 'state=closed&created=true').catch(() => [])
  ])
  const cache = new Map<string, Promise<PullRequest>>()
  const one = (i: any): Promise<PullRequest> => {
    const k = `${i.repository.full_name}#${i.number}`
    if (!cache.has(k)) cache.set(k, detail(ctx, i, account))
    return cache.get(k)!
  }
  const [m, r] = await Promise.all([Promise.all(mine.map(one)), Promise.all(review.map(one))])
  const byUpdated = (a: PullRequest, b: PullRequest): number => b.updatedAt.localeCompare(a.updatedAt)
  return {
    mergedToday: closed.filter((i) => String(i.pull_request?.merged_at ?? '').startsWith(today)).length,
    mine: m.sort(byUpdated),
    reviewRequested: r.sort(byUpdated)
  }
}
