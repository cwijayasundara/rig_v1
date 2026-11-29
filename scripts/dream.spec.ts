import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, sdlc, write } from './testkit.ts'
import { collectSignals, buildDreamPrompt } from './dream.ts'
import { wikiSyncAsync } from './wiki.ts'

test('dream exits at $0 when there are no recent review findings or unresolved blocks', () => {
  const repo = makeRepo()
  sdlc(repo, ['init', '--plugin'])
  const r = sdlc(repo, ['dream', '--dry'])
  assert.equal(r.code, 0, r.stderr)
  assert.match(r.stdout, /no recent findings.*\$0/)
})

test('dream --dry collects recent review.md findings and unresolved.json', () => {
  const repo = makeRepo()
  sdlc(repo, ['init', '--plugin'])
  write(repo, '.rig/changes/feat-a/review.md', 'verdict: changes-needed\n## Findings\n- [severity: high] [category: correctness] src/a.ts:10: missing check → add check\n')
  write(repo, '.rig/unresolved.json', JSON.stringify({ findings: [{ sensor: 'size', file: 'src/a.ts', message: 'too long' }] }))
  const signals = collectSignals(repo, 7)
  assert.equal(signals.length, 2)
  const prompt = buildDreamPrompt(signals, 7)
  assert.match(prompt, /feat-a\/review\.md/)
  assert.match(prompt, /unresolved\.json/)
  const r = sdlc(repo, ['dream', '--dry'])
  assert.equal(r.code, 0, r.stderr)
  assert.match(r.stdout, /2 source\(s\), 2 finding\(s\)/)
})

// rig-dream.yml is a workflow, not a composite action: github.action_path is empty there, and a path built on it named no file.
test('the dream workflow runs the checker where vendoring puts it', () => {
  const yml = fs.readFileSync(path.resolve(import.meta.dirname, '../templates/rig-dream.yml'), 'utf8')
  assert.doesNotMatch(yml, /github\.action_path/)
  const script = /node --disable-warning=ExperimentalWarning (\S+) dream /.exec(yml)?.[1] ?? ''
  const repo = makeRepo()
  sdlc(repo, ['init'])
  sdlc(repo, ['vendor'])
  assert.ok(fs.existsSync(path.join(repo, script)), `${script || '(no dream command found)'} does not exist in a vendored repo`)
})

test('wikiSyncAsync coalesces concurrent runs when a fresh .rig/.wiki.lock exists', () => {
  const repo = makeRepo()
  write(repo, '.rig/.wiki.lock', '99999 now\n')
  const msg = wikiSyncAsync(repo, '1')
  assert.match(msg, /already running in background/)
  assert.ok(fs.existsSync(path.join(repo, '.rig/.wiki.lock')))
})
