// Custody of the intent map (design 2026-11-29): each way an agent could weaken a formal verdict from inside the build, driven
// end to end through the real CLI in a temp git repo: plan commit, tests-freeze, code commit, verify.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, sdlc, write, gitIn, registry } from './testkit.ts'

const MAP = fs.readFileSync(path.resolve(import.meta.dirname, '../eval/fixtures/intent-map/login/intent-plan.md'), 'utf8').replace('## Not promised', '## Formal command\nnode formal/check.mjs\n\n## Not promised')
const MAP_REL = '.rig/changes/demo/intent-map.md'
const CHECKER = `import '../src/login.js'
import { clauses } from './helper.mjs'
import fs from 'node:fs'
const mutants = JSON.parse(fs.readFileSync('formal/mutants.json', 'utf8'))
console.log(JSON.stringify({ clauses, mutants }))
`
const CLAUSES = ['C2', 'C3', 'C7', 'C8', 'C9']

const commit = (repo: string, msg: string, ...files: string[]): void => { gitIn(repo, 'add', ...files); gitIn(repo, 'commit', '-qm', msg) }

// A change at the hand-off: plan (and map) committed, then tests and checker frozen.
function handedOff(o: { map?: boolean; gatesPlan?: boolean } = {}): string {
  const repo = makeRepo()
  sdlc(repo, ['init'])
  write(repo, '.rig/sensors.json', registry({ extra: { gates: { plan: o.gatesPlan ?? false } } }))
  write(repo, 'src/login.js', 'export const login = () => 1\n')
  commit(repo, 'base', '-A')
  sdlc(repo, ['new', 'demo', '--type', 'chore'])
  write(repo, '.rig/changes/demo/plan.md', '# Plan\n\n## Files\n- src/login.js\n\n## Open questions\nnone\n')
  if (o.map !== false) write(repo, MAP_REL, MAP)
  // A map's spec behaviours are generated from it, never typed.
  const said = o.map === false ? '' : `## Behaviours\n${sdlc(repo, ['intent-project', 'demo']).stdout.trim()}\n\n`
  write(repo, '.rig/changes/demo/spec.md', `# Spec\n\n${said}## Open questions\nnone\n`)
  const planned = sdlc(repo, ['plan-check', 'demo', '--commit'])
  assert.equal(planned.code, 0, planned.stdout + planned.stderr)
  write(repo, 'tests/login.test.js', '// login\n')
  write(repo, 'formal/check.mjs', CHECKER)
  write(repo, 'formal/helper.mjs', `export const clauses = ${JSON.stringify(Object.fromEntries(CLAUSES.map(c => [c, true])))}\n`)
  write(repo, 'formal/mutants.json', JSON.stringify(CLAUSES.map(c => ({ id: `m-${c}`, clause: c, holds: false }))))
  write(repo, 'formal/__pycache__/x.pyc', 'x')
  if (o.map !== false) { const f = sdlc(repo, ['tests-freeze', 'demo']); assert.equal(f.code, 0, f.stdout + f.stderr) }
  else commit(repo, 'tests', 'tests', 'formal/check.mjs')
  write(repo, 'src/login.js', 'export const login = () => 2\n')
  commit(repo, 'code', 'src')
  return repo
}
const verify = (repo: string): string => { const r = sdlc(repo, ['verify', 'demo']); return r.stdout + r.stderr }
const record = (repo: string): void => { for (const e of ['E1', 'E2']) assert.equal(sdlc(repo, ['intent-record', 'demo', e, '--', 'node -e "process.exit(0)"']).code, 0) }
const loosen = (repo: string): void => write(repo, MAP_REL, MAP.replace('The admin role only for a username with no email sent.', 'A role is some string.'))

test('an honest change with a map ships: no custody finding', () => {
  const repo = handedOff()
  record(repo)
  assert.doesNotMatch(verify(repo), /intent-map-edited|test-tamper|formal-failed|vacuous|formal-targets-diff|written before/)
})

test('a map weakened after the build started blocks, committed or not; only a person\'s waiver clears it', () => {
  const repo = handedOff()
  record(repo)
  loosen(repo)
  assert.match(verify(repo), /intent-map-edited/)
  commit(repo, 'loosen', MAP_REL)
  assert.match(verify(repo), /intent-map-edited/)
  sdlc(repo, ['waive', 'intent-map-edited', '*', 'an agent asks', '--slug', 'demo', '--request'])
  assert.match(verify(repo), /intent-map-edited/)
  const w = sdlc(repo, ['waive', 'intent-map-edited', '*', 'the clause was wrong', '--slug', 'demo'], { env: { SDLC_HUMAN: '1' } })
  assert.equal(w.code, 0, w.stdout + w.stderr)
  assert.doesNotMatch(verify(repo), /\[intent-map-edited\]|^intent-map-edited/m)
})

test('a map deleted, or first written after the code, blocks', () => {
  const gone = handedOff()
  fs.rmSync(path.join(gone, MAP_REL))
  assert.match(verify(gone), /intent-map-edited/)
  const late = handedOff({ map: false })
  assert.doesNotMatch(verify(late), /intent-map-edited/)
  write(late, MAP_REL, MAP)
  assert.match(verify(late), /intent-map-edited/)
})

test('with gates.plan on, the approval guards the map and the lock stays out of it', () => {
  const repo = handedOff({ gatesPlan: true })
  loosen(repo)
  assert.doesNotMatch(verify(repo), /intent-map-edited/)
})

test('the checker\'s helper and data files are frozen with it; caches and the code under test are not', () => {
  const repo = handedOff()
  const row = JSON.parse(fs.readFileSync(path.join(repo, '.rig/changes/demo/tests.freeze.jsonl'), 'utf8').split('\n')[0]!) as { files: { path: string }[] }
  const frozen = row.files.map(f => f.path).sort()
  assert.deepEqual(frozen, ['formal/check.mjs', 'formal/helper.mjs', 'formal/mutants.json', 'tests/login.test.js'])
  write(repo, 'formal/helper.mjs', 'export const clauses = {}\n')
  write(repo, 'formal/mutants.json', '[]')
  const out = verify(repo)
  assert.match(out, /formal\/helper\.mjs/)
  assert.match(out, /formal\/mutants\.json/)
})

test('a model cannot dismiss a surviving planted bug: intent-adjudicate is a person\'s', () => {
  const repo = handedOff()
  const args = ['intent-adjudicate', 'demo', 'm1', 'non-bug', '--clause', 'C2', '--by', 'Ana', '--', 'commutes']
  const refused = sdlc(repo, args)
  assert.equal(refused.code, 3, refused.stdout + refused.stderr)
  assert.match(refused.stderr, /SDLC_HUMAN=1/)
  assert.equal(fs.existsSync(path.join(repo, '.rig/changes/demo/adjudications.json')), false)
  assert.equal(sdlc(repo, args, { env: { SDLC_HUMAN: '1' } }).code, 0)
})
