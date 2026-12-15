import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { PullRequest, PullRequests } from '../../shared/types'

const run = promisify(execFile)

const FRAGMENT = `
  ... on PullRequest {
    number title url isDraft reviewDecision mergeable updatedAt viewerSubscription
    author { login }
    repository { nameWithOwner }
    commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
  }`

const QUERY = `query {
  mine: search(query: "is:pr is:open author:@me archived:false sort:updated-desc", type: ISSUE, first: 50) { nodes { ${FRAGMENT} } }
  review: search(query: "is:pr is:open review-requested:@me archived:false sort:updated-desc", type: ISSUE, first: 50) { nodes { ${FRAGMENT} } }
}`

function map(n: any): PullRequest {
  const state = n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state
  return {
    number: n.number,
    title: n.title,
    url: n.url,
    repo: n.repository.nameWithOwner,
    isDraft: n.isDraft,
    reviewDecision: n.reviewDecision,
    checks: state === 'EXPECTED' ? 'PENDING' : (state ?? 'NONE'),
    mergeable: n.mergeable,
    updatedAt: n.updatedAt,
    author: n.author?.login ?? ''
  }
}

export async function fetchPullRequests(): Promise<PullRequests> {
  let stdout: string
  try {
    ;({ stdout } = await run('gh', ['api', 'graphql', '-f', `query=${QUERY}`], { maxBuffer: 10 * 1024 * 1024 }))
  } catch (e: any) {
    throw new Error(`gh fallito: ${(e.stderr || e.message || '').toString().slice(0, 200)}`)
  }
  const data = JSON.parse(stdout).data
  return {
    mine: data.mine.nodes.filter(Boolean).map(map),
    // unsubscribe/ignore da GitHub = "non mi interessa piu'": la PR esce dalla lista review anche se la richiesta resta
    reviewRequested: data.review.nodes.filter((n: any) => n && n.viewerSubscription !== 'UNSUBSCRIBED' && n.viewerSubscription !== 'IGNORED').map(map)
  }
}
