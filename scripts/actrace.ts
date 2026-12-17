// AC -> test link (shop_app 2026-10-27): the table that mapped an acceptance criterion to its test was kept by hand in the target
// and drifted. A change started from an intent ships only when each AC-n.m its behaviours cite is named by a test file.
import { ROOT, read, git } from './core.ts'
import { isTest } from './model.ts'
import type { Paths } from './registry.ts'
import { allIntents, intentOf } from './chart.ts'
import { TAMPER_PATTERNS } from './sensors.ts'

const AC_RE = /\bAC-\d+\.\d+\b/g

// "Named" is not "ran" (code-modernization JPetStore: skipped tests were counted as covering rules). A line naming an AC does not
// count when it, or an annotation line directly above it (a skip decorator or annotation), carries a skip/disable marker.
// Not caught: a skip inside the test body (Go t.Skip) and a runner that executes nothing; the unit sensor reports the latter.
const skipped = (l: string): boolean => TAMPER_PATTERNS.some(p => p.re.test(l))
// keep: the 1-based lines that may count (the lines a branch adds, for a change's behaviours in check.ts); all of them by default.
export function namingText(source: string, keep: (n: number) => boolean = () => true): string {
  let annotatedSkip = false // a skip marker on an annotation line directly above
  return source.split('\n').filter((l, i) => {
    const drop = annotatedSkip || skipped(l)
    annotatedSkip = /^\s*@/.test(l) && (annotatedSkip || skipped(l))
    return !drop && keep(i + 1)
  }).join('\n')
}

// The test files naming a requirement id (AC-1.2 or ac_1_2, DR-3 or dr_3, any case). Every test file is read once.
// Bounded on both sides, so ac_1_10 or AC-1.20 never counts as a test of AC-1.1 or AC-1.2.
export function testsNaming(paths: Paths): (id: string) => string[] {
  const files = [...new Set([...(git(['ls-files']) ?? '').split('\n'), ...(git(['ls-files', '--others', '--exclude-standard']) ?? '').split('\n')])].filter(f => f && isTest(f, paths))
  const texts = files.map(f => { try { return { f, text: namingText(read(`${ROOT}/${f}`)).toLowerCase() } } catch { return { f, text: '' } } })
  return id => { const re = new RegExp(`(?<![a-z0-9.])${id.toLowerCase().replace('-', '[-_]').replace('.', '[._]')}(?![\\d.])`); return texts.filter(t => re.test(t.text)).map(t => t.f) }
}

// Each change's files, from the commits that touched its record: the record and the code are committed together, so the link needs no upkeep by hand.
export function changeFiles(): Map<string, Set<string>> {
  const by = new Map<string, Set<string>>()
  for (const commit of (git(['-c', 'core.quotePath=false', 'log', '--full-diff', '--name-only', '--format=%x00', '--', '.rig/changes']) ?? '').split('\0')) {
    const files = commit.split('\n').filter(Boolean), code = files.filter(f => !/^\.(rig|claude)\//.test(f))
    for (const slug of new Set(files.flatMap(f => /^\.rig\/changes\/([^/]+)\//.exec(f)?.[1] ?? []))) by.set(slug, new Set([...(by.get(slug) ?? []), ...code]))
  }
  return by
}

// The test files naming an id as sprint `n` means it. Ids restart in every sprint's PRD (2026-12-17: sprint 2 was MET by sprint 1's AC-1.1
// test), so when another sprint cites the id too, a file only that sprint's changes committed does not count. `own`: files this branch changes.
// Not caught: a file both sprints committed counts for both. A file no change owns counts for every sprint.
export function testsOfSprint(paths: Paths): (id: string, n: number, own?: string[]) => string[] {
  const naming = testsNaming(paths), intents = allIntents()
  let files: Map<string, Set<string>> | undefined
  return (id, n, own = []) => {
    const found = naming(id), rivals = intents.filter(i => i.sprint !== n && i.behaviours.some(b => b.rules.includes(id) || b.reqs.includes(id)))
    if (!found.length || !rivals.length) return found
    const by = files ??= changeFiles(), touched = (is: { slug: string }[]): string[] => is.flatMap(i => [...(by.get(i.slug) ?? [])])
    const mine = new Set([...own, ...touched(intents.filter(i => i.sprint === n))]), theirs = new Set(touched(rivals))
    return found.filter(f => mine.has(f) || !theirs.has(f))
  }
}

// Each "B<n> AC-x.y" cited by the intent's behaviours that no test file of its sprint names (as AC-x.y or ac_x_y, any case).
export function untestedAcs(slug: string, paths: Paths, branch: { file: string }[]): string[] {
  const intent = intentOf(slug)
  if (!intent || !paths.tests.length) return []
  const cited = intent.behaviours.flatMap(b => [...new Set(`${b.rules.join(' ')} ${b.text}`.match(AC_RE) ?? [])].map(ac => ({ b: b.id, ac })))
  if (!cited.length) return []
  const naming = testsOfSprint(paths)
  return cited.filter(({ ac }) => !naming(ac, intent.sprint ?? -1, branch.map(d => d.file)).length).map(({ b, ac }) => `${b} ${ac}`)
}
