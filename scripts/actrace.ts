// AC -> test link (shop_app 2026-10-27): the table that mapped an acceptance criterion to its test was kept by hand in the target
// and drifted. A change started from an intent ships only when each AC-n.m its behaviours cite is named by a test file.
import { ROOT, read, git } from './core.ts'
import { isTest } from './model.ts'
import type { Paths } from './registry.ts'
import { intentOf } from './chart.ts'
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

// Each "B<n> AC-x.y" cited by the intent's behaviours that no test file names (as AC-x.y or ac_x_y, any case).
export function untestedAcs(slug: string, paths: Paths): string[] {
  const intent = intentOf(slug)
  if (!intent || !paths.tests.length) return []
  const cited = intent.behaviours.flatMap(b => [...new Set(`${b.rules.join(' ')} ${b.text}`.match(AC_RE) ?? [])].map(ac => ({ b: b.id, ac })))
  if (!cited.length) return []
  const naming = testsNaming(paths)
  return cited.filter(({ ac }) => !naming(ac).length).map(({ b, ac }) => `${b} ${ac}`)
}
