import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { Account, PullRequest, PullRequests } from '../../shared/types'

const run = promisify(execFile)

const FRAGMENT = `
  ... on PullRequest {
    number title url isDraft state reviewDecision mergeable updatedAt viewerSubscription mergeStateStatus headRefName baseRefName
    autoMergeRequest { enabledAt }
    author { login }
    repository { nameWithOwner }
    commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
    comments(last: 50) { nodes { author { __typename login } createdAt reactionGroups { viewerHasReacted } } }
    reviews(last: 50) { nodes { author { __typename login } createdAt body reactionGroups { viewerHasReacted } } }
    reviewThreads(last: 50) { nodes { isResolved comments(last: 30) { nodes { author { __typename login } createdAt reactionGroups { viewerHasReacted } } } } }
  }`

const today = (): string => new Date().toISOString().slice(0, 10)

const query = (): string => `query {
  viewer { login }
  merged: search(query: "is:pr is:merged author:@me merged:>=${today()}", type: ISSUE, first: 1) { issueCount }
  mine: search(query: "is:pr is:open author:@me archived:false sort:updated-desc", type: ISSUE, first: 50) { nodes { ${FRAGMENT} } }
  review: search(query: "is:pr is:open review-requested:@me archived:false sort:updated-desc", type: ISSUE, first: 50) { nodes { ${FRAGMENT} } }
}`

interface Cm { author?: { __typename?: string; login: string } | null; createdAt: string; body?: string; reactionGroups?: Array<{ viewerHasReacted: boolean }> }

/**
 * Commenti di altri piu' recenti del mio ultimo commento (issue, review, thread non risolti)
 * a cui non ho messo nessuna reaction. Se non ho mai commentato contano tutti.
 */
export function countPending(n: any, me: string): number {
  const all: Cm[] = [
    ...(n.comments?.nodes ?? []),
    ...(n.reviews?.nodes ?? []).filter((r: Cm) => r?.body?.trim()),
    ...(n.reviewThreads?.nodes ?? []).filter((t: any) => t && !t.isResolved).flatMap((t: any) => t.comments?.nodes ?? [])
  ].filter(Boolean)
  const mine = (c: Cm): boolean => c.author?.login?.toLowerCase() === me.toLowerCase()
  const last = Math.max(0, ...all.filter(mine).map((c) => Date.parse(c.createdAt)))
  // bot (SonarQube, Codacy, Copilot...): non sono commenti a cui rispondere
  const bot = (c: Cm): boolean => c.author?.__typename === 'Bot' || /\[bot\]$|^(sonar|codacy|copilot)/i.test(c.author?.login ?? '')
  return all.filter((c) => !mine(c) && !bot(c) && Date.parse(c.createdAt) > last && !c.reactionGroups?.some((g) => g.viewerHasReacted)).length
}

function map(n: any, account: string, me: string): PullRequest {
  const state = n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state
  return {
    account,
    number: n.number,
    title: n.title,
    url: n.url,
    repo: n.repository.nameWithOwner,
    isDraft: n.isDraft,
    state: n.isDraft ? 'DRAFT' : 'OPEN',
    reviewDecision: n.reviewDecision,
    checks: state === 'EXPECTED' ? 'PENDING' : (state ?? 'NONE'),
    mergeable: n.mergeable,
    updatedAt: n.updatedAt,
    author: n.author?.login ?? '',
    autoMerge: n.autoMergeRequest != null,
    headRef: n.headRefName ?? '',
    baseRef: n.baseRefName ?? '',
    mergeState: n.mergeStateStatus ?? '',
    pendingComments: countPending(n, me)
  }
}

/** Account GitHub noti alla CLI gh (gh auth login, uno per account); l'id e' il login. */
export async function ghAccounts(): Promise<Account[]> {
  let out = ''
  try {
    // gh recenti sanno rispondere in JSON; le vecchie versioni ripiegano sul testo
    out = (await run('gh', ['auth', 'status', '--json', 'hosts'])).stdout
    const hosts = JSON.parse(out).hosts as Record<string, Array<{ login: string }>>
    return (hosts['github.com'] ?? []).map((a) => ({ id: a.login, name: a.login }))
  } catch {
    try {
      const r: any = await run('gh', ['auth', 'status', '--hostname', 'github.com']).catch((e) => e)
      const text = `${r.stdout ?? ''}\n${r.stderr ?? ''}`
      const logins = [...text.matchAll(/Logged in to github\.com (?:account (\S+)|as (\S+))/g)].map((m) => m[1] ?? m[2])
      return [...new Set(logins)].map((id) => ({ id, name: id }))
    } catch {
      return []
    }
  }
}

export async function fetchPullRequests(account: string): Promise<PullRequests> {
  if (!/^[A-Za-z0-9-]{1,39}$/.test(account)) throw new Error(`Account GitHub non valido: ${account}`)
  let stdout: string
  try {
    // il token dell'account viene dal portachiavi di gh: nessun cambio dell'account attivo
    const token = (await run('gh', ['auth', 'token', '--hostname', 'github.com', '--user', account])).stdout.trim()
    ;({ stdout } = await run('gh', ['api', 'graphql', '-f', `query=${query()}`], { maxBuffer: 10 * 1024 * 1024, env: { ...process.env, GH_TOKEN: token } }))
  } catch (e: any) {
    throw new Error(`gh fallito (${account}): ${(e.stderr || e.message || '').toString().slice(0, 200)}`)
  }
  const data = JSON.parse(stdout).data
  const me: string = data.viewer?.login ?? account
  return {
    mergedToday: Number(data.merged?.issueCount) || 0,
    mine: data.mine.nodes.filter(Boolean).map((n: any) => map(n, account, me)),
    // unsubscribe/ignore da GitHub = "non mi interessa piu'": la PR esce dalla lista review anche se la richiesta resta
    reviewRequested: data.review.nodes.filter((n: any) => n && n.viewerSubscription !== 'UNSUBSCRIBED' && n.viewerSubscription !== 'IGNORED').map((n: any) => map(n, account, me))
  }
}
