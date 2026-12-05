// Red proof against the base: a feature's or bugfix's new tests must fail on the base code, a refactor's must pass there.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './core.ts'
import { isTest, matchesAny, type FileDiff, type Finding } from './model.ts'
import { loadErrorOnly } from './sensors.ts'
import { runCommand, recordRun } from './runs.ts'
import { withBaseTree } from './basetree.ts'
import { commandFor, builtinOptions, type Registry } from './registry.ts'

export function proofOnBase(slug: string, config: Registry, diffs: FileDiff[], base: string, mode: 'red' | 'green', budgetMs: number, bugfix = false): Finding[] {
  const block = (message: string, fix: string): Finding[] => [{ sensor: 'red-proof', severity: 'block', message, fix }]
  const id = String(builtinOptions(config, 'red-proof').sensor ?? 'unit')
  const unit = config.sensors.find(s => s.id === id && s.cmd && s.enabled)
  const cmd = unit ? commandFor(unit, null) : null
  const tests = diffs.filter(d => d.status !== 'D' && !d.binary && isTest(d.file, config.paths)).map(d => d.file)
  // Support files (fixtures, testdata) travel with the tests, or a test that needs them would fail on the base for the wrong reason.
  const overlay = diffs.filter(d => d.status !== 'D' && !d.binary && (isTest(d.file, config.paths) || matchesAny(d.file, config.paths.testSupport))).map(d => d.file)
  const t0 = Date.now()
  const left = (): number => Math.max(1000, budgetMs - (Date.now() - t0))
  if (!tests.length) return mode === 'red' ? block('no test file changed, so nothing proves this change', 'write the failing test first') : []
  if (!cmd) return [{ sensor: 'red-proof', severity: 'warn', message: `no unit sensor (${id}) to run the new tests on the base`, fix: 'add a command sensor with id "unit", or set red-proof options.sensor' }]
  const tree = withBaseTree(base, tmp => {
    const sanity = runCommand(cmd, { cwd: tmp, timeoutMs: left() })
    recordRun(slug, { ...sanity, sensor: 'red-proof', source: 'ship' })
    if (sanity.exit !== 0 || sanity.timedOut) return block("can't establish red: the tests fail on the base even without the new tests", 'make the test command pass from a clean checkout of the base (dependencies, fixtures), or the person waives red-proof')
    for (const t of overlay) {
      fs.mkdirSync(path.dirname(path.join(tmp, t)), { recursive: true })
      fs.copyFileSync(path.join(ROOT, t), path.join(tmp, t))
    }
    const run = runCommand(cmd, { cwd: tmp, timeoutMs: left() })
    if (run.timedOut) return block('proof timed out: the tests did not finish on the base within the budget', 'make the test command faster, or the person waives red-proof')
    recordRun(slug, mode === 'red' ? { ...run, sensor: 'red-proof', expectFail: true, source: 'ship' } : { ...run, sensor: 'red-proof', source: 'ship' })
    if (mode === 'red' && run.exit === 0) return block('the new tests already pass on the base: they prove nothing about this change', 'write a test that fails without the change, then make it pass')
    // A bugfix's code exists on the base, so its red must be the bug's assertion; a feature's tests may fail to load there (the new code is missing).
    if (mode === 'red' && bugfix && loadErrorOnly(run.tail)) return block("the bugfix's tests fail on the base only with a load error (a missing module or symbol), not an assertion: they do not show the bug", 'test the bug through code that exists on the base, so the failure there is the assertion the fix makes pass; or the person waives red-proof')
    if (mode === 'green' && run.exit !== 0) return block("the refactor's tests fail on the base: they do not describe the behaviour being preserved", 'write characterization tests that pass on the old code first, then refactor under them')
    return []
  }, { prefix: 'rig-red-' })
  return tree.ok ? tree.value : block(tree.error, 'run `git worktree prune` and retry, check permissions for symlinks, or the person waives red-proof')
}
