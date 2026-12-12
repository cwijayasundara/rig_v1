// Hook behaviour: skill fallback, baselines, the Stop gate, and guides.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { makeRepo, sdlc, hook, write, gitIn, fromOld, registry } from './testkit.ts'
import { pathToFileURL } from 'node:url'

let repo: string
beforeEach(() => {
  repo = makeRepo()
})

test('Stop is silent outside sdlc repos and on turns that changed no source', () => {
  write(repo, 'src/x.js', 'x\n')
  assert.equal(stop().stdout, '')
  sdlc(repo, ['init'])
  write(repo, '.rig/sensors.json', fromOld({ fast: { test: 'node -e "require(\'fs\').writeFileSync(\'ran.txt\', \'1\')"' } }))
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  hook(repo, 'prompt-submit', {})
  write(repo, '.rig/STATE.md', '---\nchange:\n---\nnotes\n')
  assert.equal(stop().stdout, '')
  assert.ok(!fs.existsSync(path.join(repo, 'ran.txt')), 'no commands run on a no-op turn')
})

test('Stop blocks twice, then lets the turn end with a system message and unresolved.json; a fix clears it', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  hook(repo, 'prompt-submit', {})
  tamper()
  for (const n of [1, 2]) {
    const out = JSON.parse(stop().stdout)
    assert.equal(out.decision, 'block')
    assert.match(out.reason, new RegExp(`attempt ${n}/2[\\s\\S]*test-tamper[\\s\\S]*test/a\\.test\\.js:1`))
  }
  const third = JSON.parse(stop().stdout)
  assert.match(third.systemMessage, /1 problem\(s\) unresolved after 2 attempts/)
  assert.ok(fs.existsSync(path.join(repo, '.rig/unresolved.json')))
  write(repo, 'test/a.test.js', "it('x', () => {})\n")
  assert.equal(stop().stdout, '')
  assert.ok(!fs.existsSync(path.join(repo, '.rig/unresolved.json')))
})

test('a block that survives a fix is listed as still failing, with no scripted reasoning; a new block is not', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  hook(repo, 'prompt-submit', {})
  tamper()
  assert.doesNotMatch(JSON.parse(stop().stdout).reason, /Still failing/, 'a first block has no fix to question')
  const again = JSON.parse(stop().stdout).reason as string
  assert.match(again, /Still failing after your last fix:\n- test-tamper test\/a\.test\.js/)
  assert.doesNotMatch(again, /premise|one sentence/, 'the failures go back; how to reason about them does not')
  hook(repo, 'prompt-submit', {})
  tamper()
  JSON.parse(stop().stdout)
  write(repo, 'test/a.test.js', "it('x', () => {})\n")
  write(repo, 'test/b.test.js', "it.only('y', () => {})\n")
  const moved = JSON.parse(stop().stdout).reason as string
  assert.match(moved, /attempt 2\/2[\s\S]*test\/b\.test\.js/)
  assert.doesNotMatch(moved, /Still failing/, 'the last fix worked; this block is new')
})

test('a block whose message carries a count still survives when a fix only moves the count', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  write(repo, '.rig/sensors.json', fromOld({ limits: { fileLines: 10 } }))
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `export const v${i} = ${i}`).join('\n') + '\n'
  write(repo, 'src/a.js', lines(8))
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  hook(repo, 'prompt-submit', {})
  write(repo, 'src/a.js', lines(15))
  assert.match(JSON.parse(stop().stdout).reason, /grew to 15 lines/)
  write(repo, 'src/a.js', lines(13))
  assert.match(JSON.parse(stop().stdout).reason, /grew to 13 lines[\s\S]*Still failing after your last fix:[\s\S]*size src\/a\.js/)
})

test('a harness file changed by Bash blocks at Stop; the same change through Edit only warns', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  write(repo, '.rig/sensors.json', fromOld({ limits: { diffLines: 500 } }))
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  hook(repo, 'prompt-submit', {})
  write(repo, '.rig/sensors.json', fromOld({ limits: { diffLines: 900 } }))
  assert.match(JSON.parse(stop().stdout).reason, /outside Write\/Edit/)
  hook(repo, 'prompt-submit', {})
  write(repo, '.rig/sensors.json', fromOld({ limits: { diffLines: 950 } }))
  hook(repo, 'post-edit', { tool_input: { file_path: path.join(repo, '.rig/sensors.json') } })
  const warned = JSON.parse(stop().stdout) as { decision?: string; systemMessage?: string }
  assert.equal(warned.decision, undefined, 'a warning does not block')
  assert.match(warned.systemMessage ?? '', /1 warning.*harness-tamper/)
})

test('contract files registered by sdlc in the turn are not harness-tamper', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  write(repo, '.rig/sensors.json', fromOld({}))
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  hook(repo, 'prompt-submit', {})
  const lib = path.resolve(import.meta.dirname, 'contracts.ts')
  spawnSync('node', ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', `import { registerContracts } from ${JSON.stringify(pathToFileURL(lib).href)}; registerContracts(['docs/contracts/cart.md'])`], { cwd: repo, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: repo } })
  assert.match(fs.readFileSync(path.join(repo, '.rig/sensors.json'), 'utf8'), /docs\/contracts\/cart\.md/)
  assert.doesNotMatch(stop().stdout, /harness-tamper/)
})

test('post-edit blocks a single edited file with exit 2 and records the edit', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  hook(repo, 'prompt-submit', {})
  tamper()
  const r = hook(repo, 'post-edit', { tool_input: { file_path: path.join(repo, 'test/a.test.js') } })
  assert.equal(r.code, 2)
  assert.match(r.stderr, /test skipped or focused/)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(repo, '.rig/.gate'), 'utf8')).tool, ['test/a.test.js'])
})

test('a corrupt gate file never wedges the session', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  hook(repo, 'prompt-submit', {})
  fs.writeFileSync(path.join(repo, '.rig/.gate'), '{not json')
  tamper()
  assert.equal(JSON.parse(stop().stdout).decision, 'block')
})

test('a protected-only diff creates no ad-hoc change; contract edits are tier M', () => {
  sdlc(repo, ['init'])
  write(repo, '.rig/sensors.json', fromOld({ limits: { diffLines: 500 } }))
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  hook(repo, 'prompt-submit', {})
  write(repo, '.rig/sensors.json', fromOld({ limits: { diffLines: 900 } }))
  stop()
  assert.ok(!fs.existsSync(path.join(repo, '.rig/changes')) || fs.readdirSync(path.join(repo, '.rig/changes')).length === 0)
})

test('a gate file with wrongly typed fields never crashes the hooks', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  hook(repo, 'prompt-submit', {})
  fs.writeFileSync(path.join(repo, '.rig/.gate'), '{"blocks":null,"agents":null}')
  tamper()
  assert.equal(JSON.parse(stop().stdout).decision, 'block')
})

const contextOf = (r: { stdout: string }) => (r.stdout ? (JSON.parse(r.stdout).hookSpecificOutput?.additionalContext as string | undefined) : undefined)
const edit = (rel: string, session = 's1') => {
  write(repo, rel, 'export const x = 1\n')
  return hook(repo, 'post-edit', { session_id: session, tool_input: { file_path: path.join(repo, rel) } })
}

test('init copies the default guides into .rig/guides', () => {
  sdlc(repo, ['init'])
  assert.deepEqual(fs.readdirSync(path.join(repo, '.rig/guides')).sort(), ['contracts.md', 'engineering.md', 'irreversible.md', 'testing.md'])
})

test('a guide is injected the first time a matching file is edited in a session, and again after compaction', () => {
  sdlc(repo, ['init'])
  write(repo, '.rig/sensors.json', registry({ contracts: { files: ['schema/**'] } })) // @contracts guides follow the declared contract files
  assert.match(contextOf(edit('src/order.ts')) ?? '', /# Engineering rules/)
  assert.equal(contextOf(edit('src/other.ts')), undefined)
  assert.match(contextOf(edit('test/order.test.ts')) ?? '', /# Testing rules/)
  assert.match(contextOf(edit('schema/billing.sql')) ?? '', /# Contract rules/)
  assert.match(contextOf(edit('src/order.ts', 's2')) ?? '', /# Engineering rules/, 'a new session gets the guides again')
  hook(repo, 'session-start', { session_id: 's1', source: 'compact' })
  assert.match(contextOf(edit('src/order.ts')) ?? '', /# Engineering rules/)
  assert.equal(contextOf(edit('README.md', 's3')), undefined, 'ignored files get no engineering guide')
})

test('session start lists guide names without their bodies', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  const ctx = JSON.parse(hook(repo, 'session-start', { session_id: 's1', source: 'startup' }).stdout).hookSpecificOutput.additionalContext
  assert.match(ctx, /Guides \(injected when you first touch matching files\): contracts, engineering, irreversible, testing/)
  assert.doesNotMatch(ctx, /Iron rules/)
})

test('I3: Stop ratchets a known-red command that now passes; it then blocks when it fails again', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  const lint = 'node -e "process.exit(require(\'fs\').existsSync(\'bad.flag\') ? 1 : 0)"'
  write(repo, '.rig/sensors.json', fromOld({ fast: { lint }, knownRed: ['fast.lint'] }) + '\n')
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  hook(repo, 'prompt-submit', {})
  write(repo, 'src/a.js', 'export const a = 1\n')
  assert.equal(stop().stdout, '')
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(repo, '.rig/sensors.json'), 'utf8')).knownRed, [])
  write(repo, 'src/a.js', 'export const a = 2\n')
  assert.equal(stop().stdout, '', 'the ratchet write is not harness-tamper')
  write(repo, 'bad.flag', 'x\n')
  const out = JSON.parse(stop().stdout)
  assert.equal(out.decision, 'block')
  assert.match(out.reason, /\[lint\][\s\S]*lint failed/)
})

test('a known-red command that still fails blocks the first Stop once with its tail, then only warns; a no-diff Stop is silent', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  const red = 'node -e "console.log(\'AssertionError refund 404\'); process.exit(1)"'
  write(repo, '.rig/sensors.json', fromOld({ fast: { lint: red }, knownRed: ['fast.lint'] }) + '\n')
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  hook(repo, 'prompt-submit', {})
  assert.equal(stop().stdout, '', 'no diff: no nudge')
  write(repo, 'src/a.js', 'export const a = 1\n')
  const out = JSON.parse(stop().stdout)
  assert.equal(out.decision, 'block')
  assert.match(out.reason, /these suites were red before this change and still fail[\s\S]*never edit or skip the tests[\s\S]*AssertionError refund 404/)
  assert.ok(!fs.existsSync(path.join(repo, '.rig/unresolved.json')), 'the nudge is not an unresolved block')
  const second = stop().stdout
  assert.ok(!second.includes('"block"'), 'the same session is nudged once')
  hook(repo, 'prompt-submit', {})
  write(repo, 'src/a.js', 'export const a = 2\n')
  assert.ok(!stop().stdout.includes('"block"'), 'and not again on a later turn')
})

const stop = () => hook(repo, 'stop', { session_id: 's1' })
const tamper = () => write(repo, 'test/a.test.js', "it.only('x', () => {})\n")

test('harness files untracked at turn start and committed unchanged in the turn are not harness-tamper', () => {
  sdlc(repo, ['new', 'xx', '--type', 'chore'])
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  write(repo, '.claude/agents/rig-scout.md', '# scout\n')
  write(repo, 'CLAUDE.md', '# project\n')
  hook(repo, 'prompt-submit', {})
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'chore: onboard')
  write(repo, 'src/a.js', 'export const a = 1\n')
  assert.equal(stop().stdout, '', 'committing pre-existing harness files is not tampering')
  write(repo, 'CLAUDE.md', '# changed by Bash\n')
  const out = JSON.parse(stop().stdout)
  assert.match(out.reason, /harness-tamper[\s\S]*CLAUDE\.md/, 'changing one in the same turn still blocks')
})

test('Stop skips the fast commands on a tree they already passed, and still judges the diff with the sensors', () => {
  sdlc(repo, ['init'])
  write(repo, '.rig/sensors.json', fromOld({ fast: { test: 'node -e "require(\'fs\').appendFileSync(\'ran.txt\', \'1\')"' } }))
  // The marker is ignored, as a real test's scratch output would be: the stamp covers tracked and untracked files, not ignored ones.
  fs.appendFileSync(path.join(repo, '.gitignore'), 'ran.txt\n')
  gitIn(repo, 'add', '.')
  gitIn(repo, 'commit', '-qm', 'cfg')
  const ran = () => (fs.existsSync(path.join(repo, 'ran.txt')) ? fs.readFileSync(path.join(repo, 'ran.txt'), 'utf8').length : 0)
  hook(repo, 'prompt-submit', {})
  write(repo, 'src/x.js', 'export const x = 1\n')
  assert.equal(stop().stdout, '')
  assert.equal(ran(), 1, 'first tree: the fast command runs')
  hook(repo, 'prompt-submit', {})
  write(repo, 'src/x.js', 'export const x = 2\n')
  assert.equal(stop().stdout, '')
  assert.equal(ran(), 2, 'a new tree: the fast command runs again')
  hook(repo, 'prompt-submit', {})
  write(repo, 'src/x.js', 'export const x = 1\n')
  assert.equal(stop().stdout, '')
  assert.equal(ran(), 2, 'back on a tree that passed: the fast command is skipped')
  const gate = JSON.parse(fs.readFileSync(path.join(repo, '.rig/.gate'), 'utf8'))
  assert.equal(gate.trees.length, 2)
  // The sensors still judge the turn's diff on a cached tree.
  hook(repo, 'prompt-submit', {})
  tamper()
  assert.equal(JSON.parse(stop().stdout).decision, 'block')
})

test('a typed /rig:approve <target> (either spelling) records the approval and tells the model to carry on; a bare one is left to the skill\'s question', () => {
  sdlc(repo, ['init'])
  sdlc(repo, ['new', 'demo', '--type', 'feature'])
  write(repo, '.rig/changes/demo/spec.md', '# Spec\n\n## Behaviours\n- B1 x\n\n## Open questions\nnone\n')
  write(repo, '.rig/changes/demo/plan.md', '# Plan\n\n## Open questions\nnone\n')
  const approval = path.join(repo, '.rig/changes/demo/approval.json')
  const ask = (prompt: string) => JSON.parse(hook(repo, 'prompt-submit', { prompt }).stdout).hookSpecificOutput.additionalContext as string
  assert.equal(hook(repo, 'prompt-submit', { prompt: 'please /rig:approve demo' }).stdout, '', 'only a prompt that starts with the command counts')
  assert.ok(!fs.existsSync(approval))
  assert.equal(hook(repo, 'prompt-submit', { prompt: '/rig:approve' }).stdout, '', 'a bare command is the skill\'s: it asks, and Cancel must leave nothing')
  assert.ok(!fs.existsSync(approval), 'a bare command approves nothing before the person answers')
  assert.match(ask('/rig:approve demo'), /recorded it/)
  const first = fs.readFileSync(approval, 'utf8')
  assert.match(ask('/rig-approve demo design'), /already approved/, 'the old stage word is ignored')
  assert.equal(fs.readFileSync(approval, 'utf8'), first, 'a repeat writes nothing')
})

test('Stop does not continue a change that waits at a human gate or has no active change', () => {
  assert.equal(stop().stdout, '')
  sdlc(repo, ['new', 'gated', '--type', 'feature'])
  assert.equal(stop().stdout, '', 'a feature before its design approval is a person step, not an auto step')
})

// shop_app sprint 1 2026-10-28: /rig-start ran on an Opus main thread with a long context; the model-role warning only showed at a later Stop.
test('/rig-start on a large context or another model shows a nudge', () => {
  sdlc(repo, ['init'])
  const t = path.join(repo, 'transcript.jsonl')
  const row = (model: string, read: number): string => JSON.stringify({ type: 'assistant', message: { model, usage: { input_tokens: 10, cache_read_input_tokens: read, cache_creation_input_tokens: 500 } } }) + '\n'
  const msg = (prompt: string): string => { const r = hook(repo, 'prompt-submit', { prompt, transcript_path: t }); return r.stdout ? ((JSON.parse(r.stdout) as { systemMessage?: string }).systemMessage ?? '') : '' }
  fs.writeFileSync(t, row('claude-sonnet-5-5', 120000))
  assert.match(msg('/rig-start x'), /~121k tokens.*\/clear/)
  assert.match(msg('/rig:start x'), /~121k tokens/)
  assert.doesNotMatch(msg('/rig-start x'), /\/model/)
  fs.writeFileSync(t, row('claude-opus-5-5', 120000))
  assert.match(msg('/rig-start x'), /\/model sonnet/)
  assert.equal(msg('/rig-plan x'), '')
  fs.writeFileSync(t, row('claude-sonnet-5-5', 50000))
  assert.equal(msg('/rig-start x'), '')
})
