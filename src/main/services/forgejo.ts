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
interface Cm { id: number; created_at?: string; submitted_at?: string; user?: { login?: string; type?: string; is_bot?: boolean } | null; body?: string; resolver?: unknown }
const isBot = (u: Cm['user']): boolean => u?.is_bot === true || /^(bot|application)$/i.test(u?.type ?? '') || /\[bot\]$|^(sonar|codacy|copilot)/i.test(u?.login ?? '')

/** Commenti di altri (non bot) piu' recenti del mio ultimo commento, senza mia reaction; thread risolti esclusi. */
async function pendingComments(ctx: Ctx, repo: string, n: number, me: string, reviews: any[]): Promise<number> {
  const [issueComments, inline] = await Promise.all([
    get<Cm[]>(ctx, `/repos/${repo}/issues/${n}/comments`).catch(() => [] as Cm[]),
    Promise.all((reviews ?? []).map((r) => get<Cm[]>(ctx, `/repos/${repo}/pulls/${n}/reviews/${r.id}/comments`).catch(() => [] as Cm[])))
  ])
  const revBodies: Cm[] = (reviews ?? []).filter((r) => r.body?.trim()).map((r) => ({ id: r.id, created_at: r.submitted_at, user: r.user, body: r.body }))
  const all = [...issueComments, ...revBodies, ...inline.flat().filter((c) => !c.resolver)]
  const when = (c: Cm): number => Date.parse(c.created_at ?? c.submitted_at ?? '') || 0
  const mine = (c: Cm): boolean => c.user?.login?.toLowerCase() === me.toLowerCase()
  const last = Math.max(0, ...all.filter(mine).map(when))
  const cand = all.filter((c) => !mine(c) && !isBot(c.user) && when(c) > last)
  // le review (corpo) non hanno endpoint reazioni: contano come senza reaction
  const reacted = await Promise.all(
    cand.map(async (c) => {
      if (revBodies.includes(c)) return false
      const rs = await get<Array<{ user?: { login?: string } }>>(ctx, `/repos/${repo}/issues/comments/${c.id}/reactions`).catch(() => [])
      return (rs ?? []).some((r) => r.user?.login?.toLowerCase() === me.toLowerCase())
    })
  )
  return reacted.filter((x) => !x).length
}

async function detail(ctx: Ctx, issue: any, account: string, me: string): Promise<PullRequest> {
  const repo: string = issue.repository.full_name
  const n: number = issue.number
  const pr = await get<any>(ctx, `/repos/${repo}/pulls/${n}`).catch(() => null)
  const sha: string | undefined = pr?.head?.sha
  const [status, reviews] = await Promise.all([
    sha ? get<any>(ctx, `/repos/${repo}/commits/${sha}/status`).catch(() => null) : null,
    get<any[]>(ctx, `/repos/${repo}/pulls/${n}/reviews`).catch(() => [])
  ])
  const pending = me ? await pendingComments(ctx, repo, n, me, reviews ?? []).catch(() => 0) : 0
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
    mergeState: clean ? 'CLEAN' : '',
    pendingComments: pending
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
  const me: string = (await get<any>(ctx, '/user').catch(() => null))?.login ?? ''
  const cache = new Map<string, Promise<PullRequest>>()
  const one = (i: any): Promise<PullRequest> => {
    const k = `${i.repository.full_name}#${i.number}`
    if (!cache.has(k)) cache.set(k, detail(ctx, i, account, me))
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
