import type { PullRequest } from '@shared/types'

/** Filtro per repository: "owner/repo" esatto oppure solo il nome; lista vuota = tutte. */
export function repoFilter(prs: PullRequest[], repos: string[]): PullRequest[] {
  if (!repos.length) return prs
  const want = repos.map((r) => r.toLowerCase())
  return prs.filter((p) => {
    const full = p.repo.toLowerCase()
    return want.some((r) => full === r || full.endsWith('/' + r))
  })
}

export interface PrFilters {
  repos: string[]
  authors: string[]
  draft: string
  checks: string
  search: string
  approved?: string
}

const failing = (p: PullRequest): boolean => p.checks === 'FAILURE' || p.checks === 'ERROR' || p.mergeable === 'CONFLICTING'

/** Tutti i filtri delle card PR (GitHub e Forgejo): repository, autore, draft, CI, testo nel titolo. */
export function prFilter(prs: PullRequest[], f: PrFilters): PullRequest[] {
  const authors = f.authors.map((a) => a.toLowerCase())
  const q = f.search.trim().toLowerCase()
  return repoFilter(prs, f.repos).filter((p) => {
    if (authors.length && !authors.includes(p.author.toLowerCase())) return false
    if (f.approved === 'hide' && p.reviewDecision === 'APPROVED') return false
    if (f.draft === 'hide' && p.isDraft) return false
    if (f.draft === 'only' && !p.isDraft) return false
    if (f.checks === 'failing' && !failing(p)) return false
    if (f.checks === 'running' && p.checks !== 'PENDING') return false
    if (f.checks === 'passing' && p.checks !== 'SUCCESS') return false
    if (f.checks === 'ready' && !(p.mergeState === 'CLEAN' && !p.isDraft)) return false
    return !q || p.title.toLowerCase().includes(q)
  })
}
