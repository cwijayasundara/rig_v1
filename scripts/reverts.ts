// Shipped changes, the tier each shipped at, and whether it was reverted or fixed forward (proposal 2026-10-27 C1, C2, Decision 3; the
// Claude apps team's outcome data: reverts and fix-forwards). Git alone, so the report stays network-free; CI adds the numbers of merged PRs
// labelled `revert`. A fix-forward is a later commit whose message carries `Fixes-change: <slug>` (`S pr --fixes <slug>` writes it).
// The breaker reads only tier-0 merges.
import { gitIn } from './core.ts'

// fixedBy: the commits that fixed this merge forward, oldest first
export type ChangeRow = { slug: string; sha: string; date: string; tier: 0 | 1 | 2 | null; reverted: boolean; fixedBy: string[] }

export const FIXES_TRAILER = 'Fixes-change'
const FIXES = /^Fixes-change:[ \t]*([A-Za-z0-9][\w.-]*)[ \t]*$/gm
const descends = (root: string, ancestor: string, sha: string): boolean => sha !== ancestor && gitIn(root, ['merge-base', '--is-ancestor', ancestor, sha]) !== null

// Every commit on `ref` (any parent) whose message names a change it fixes, oldest first.
function fixCommits(root: string, ref: string): { sha: string; slug: string }[] {
  return (gitIn(root, ['log', ref, '--reverse', `--grep=^${FIXES_TRAILER}:`, '--format=%x00%H%n%B']) ?? '').split('\0').filter(Boolean)
    .flatMap(b => { const [sha = '', ...body] = b.split('\n'); return [...body.join('\n').matchAll(FIXES)].map(m => ({ sha, slug: m[1]! })) })
    .filter(f => f.sha)
}

const PR_MD = ':(glob).rig/changes/*/pr.md'

// `git log` blocks: a NUL, then "<sha> <date or subject>", then the names the commit touched.
const blocks = (text: string | null): { head: string; files: string[] }[] =>
  (text ?? '').split('\0').filter(Boolean).map(b => { const [head = '', ...files] = b.split('\n').filter(Boolean); return { head, files } })

const tierOf = (root: string, sha: string, slug: string): ChangeRow['tier'] => {
  const m = /^## Risk\s*\n\s*\nTier ([0-2])\b/m.exec(gitIn(root, ['show', `${sha}:.rig/changes/${slug}/pr-body.md`]) ?? '')
  return m ? (Number(m[1]) as 0 | 1 | 2) : null
}

// `ref`: whose history to read; CI passes the base so a PR cannot add merges of its own to dilute the revert rate.
// `every`: one row per merge (the breaker: a change reverted and landed again keeps its revert); else one per change, as it lands now (the report).
export function changeHistory(root: string, revertPrs: number[] = [], ref = 'HEAD', every = false): ChangeRow[] {
  const order = (gitIn(root, ['log', ref, '--first-parent', '--format=%H']) ?? '').split('\n').filter(Boolean).reverse()
  const at = new Map(order.map((sha, n) => [sha, n]))
  const seen = new Set<string>()
  const added = blocks(gitIn(root, ['log', ref, '--first-parent', '--diff-filter=A', '--name-only', '--format=%x00%H %cs', '--', PR_MD]))
    .flatMap(({ head, files }) => { const [sha = '', date = ''] = head.split(' '); return files.map(f => ({ sha, date, slug: f.split('/')[2] ?? '' })) })
    .filter(m => m.sha && m.slug && (every || (!seen.has(m.slug) && seen.add(m.slug))))
    .reverse()
  const log = gitIn(root, ['log', ref, '--format=%B']) ?? ''
  const fixes = fixCommits(root, ref)
  // A merged revert-labelled PR (a merge commit "Merge pull request #N", or a squash "Title (#N)") that deleted a change's pr.md reverts the add before it.
  const pr = (subject: string): number => Number(/ Merge pull request #(\d+)\b/.exec(subject)?.[1] ?? /\(#(\d+)\)\s*$/.exec(subject)?.[1] ?? NaN)
  const deletions = blocks(gitIn(root, ['log', ref, '--first-parent', '--diff-filter=D', '--name-only', '--format=%x00%H %s', '--', PR_MD]))
    .filter(({ head }) => revertPrs.includes(pr(head)))
    .flatMap(({ head, files }) => files.map(f => ({ slug: f.split('/')[2] ?? '', n: at.get(head.split(' ')[0] ?? '') ?? -1 })))
  return added.map((m, i) => {
    const next = added.slice(i + 1).find(o => o.slug === m.slug)
    const from = at.get(m.sha) ?? -1, to = next ? (at.get(next.sha) ?? Infinity) : Infinity
    const labelled = deletions.some(d => d.slug === m.slug && d.n > from && d.n < to)
    // a fix belongs to the latest merge of the change it comes after: one after the change landed again fixes that landing
    const fixedBy = fixes.filter(f => f.slug === m.slug && descends(root, m.sha, f.sha) && !(next && (f.sha === next.sha || descends(root, next.sha, f.sha)))).map(f => f.sha)
    return { ...m, tier: tierOf(root, m.sha, m.slug), reverted: log.includes(`This reverts commit ${m.sha}`) || labelled, fixedBy }
  })
}

export function breaker(rows: ChangeRow[], window: number, maxRate: number): string | null {
  const last = rows.filter(r => r.tier === 0).slice(-window)
  const reverted = last.filter(r => r.reverted || r.fixedBy.length).length
  return last.length && reverted / last.length > maxRate ? `tier-0 merges reverted or fixed forward: ${reverted} of ${last.length} in the last ${window} (over the risk.maxRevertRate of ${maxRate})` : null
}
