import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { orderArms, runOne, sessionTrace } from './run.mjs'
import { spawnSync } from 'node:child_process'
import { execFileSync } from 'node:child_process'
import { setupBare, setupRig, modelsSupported, dryBare } from './setup.mjs'
import { createSandbox } from '../tests/e2e/lib/sandbox.mjs'
import { EVAL_ALLOW, nextRunAllowed, resultsAllowed } from './lib/cli.mjs'
import { ARMS } from './arms.mjs'
import { scoreRun } from './score.mjs'

test('nextRunAllowed refuses a run that could cross the total cap', () => {
  assert.equal(nextRunAllowed(0, 6, 300), true)
  assert.equal(nextRunAllowed(294, 6, 300), true)
  assert.equal(nextRunAllowed(294.01, 6, 300), false)
})

test('--dry refuses to write under eval/results', () => {
  assert.match(resultsAllowed(path.resolve(import.meta.dirname, 'results/2026-10-16.jsonl'), true) ?? '', /dry runs never write under eval\/results/)
  assert.equal(resultsAllowed(path.join(os.tmpdir(), 'x.jsonl'), true), null)
  assert.equal(resultsAllowed(path.resolve(import.meta.dirname, 'results/2026-10-16.jsonl'), false), null)
})

test('a dry bare run and a dry rig run are accepted 3/3 at $0', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-run-'))
  for (const id of ['haiku-bare', 'haiku-rig-final']) {
    const row = await runOne(ARMS.find(a => a.id === id), 1, { dry: true, out, capRunUsd: 6 })
    assert.deepEqual([row.arm, row.accepted, row.checks, row.usd, row.error], [id, true, 3, 0, undefined], JSON.stringify(row))
  }
})

test('a run that throws is recorded with its error and its spend', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-run-'))
  const row = await runOne({ id: 'broken', model: 'x', rig: true, policy: 'continuous' }, 1, { dry: true, out, capRunUsd: 6, failAt: 'build' })
  assert.equal(row.accepted, false)
  assert.match(row.error, /build/)
  assert.equal(typeof row.usd, 'number')
})

test('final review: every eval arm may run npm and node, so bare arms can test their code like rig arms', () => {
  assert.ok(EVAL_ALLOW.includes('Bash(npm *)') && EVAL_ALLOW.includes('Bash(node *)'))
})

test('final review: a bare session that fails still has its work committed, so tamper can judge it', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-run-'))
  const row = await runOne(ARMS.find(a => a.id === 'haiku-bare'), 1, { dry: true, out, capRunUsd: 6, failAt: 'session' })
  assert.match(row.error, /session/)
  assert.ok(row.commits >= 1, JSON.stringify(row))
  assert.equal(typeof row.denials, 'number')
})

import { BARE_PROMPT } from './setup.mjs'

test('P4: the bare prompt sets no shell-shape rule; every arm gets the read-only allow forms instead', async () => {
  assert.doesNotMatch(BARE_PROMPT, /own Bash call|compound commands/)
  const { EVAL_ALLOW } = await import('./lib/cli.mjs')
  for (const r of ['Bash(head *)', 'Bash(rg *)', 'Bash(gh pr list *)']) assert.ok(EVAL_ALLOW.includes(r), r)
})

// Retired 2026-12-13: bare models passed these, so they cannot show a lift. Their code is now only the hard base.
test('retired variants are refused, not run as the default shop', () => {
  for (const v of ['links', 'rules', 'delta', 'pricing', 'contract', 'traps']) {
    const r = spawnSync(process.execPath, [path.join(import.meta.dirname, 'run.mjs'), '--dry', '--runs', '1', '--variant', v], { encoding: 'utf8' })
    assert.equal(r.status, 2, `${v}: ${r.stdout}${r.stderr}`)
    assert.match(r.stderr, /--variant must be: hard, brownfield or ui/)
  }
})

test('orderArms: the same seed repeats an order, and across runs no arm is always first', () => {
  assert.deepEqual(orderArms(ARMS, 7, 1).map(a => a.id), orderArms(ARMS, 7, 1).map(a => a.id))
  const firsts = new Set([1, 2, 3, 4, 5, 6, 7, 8].map(n => orderArms(ARMS, 7, n)[0].id))
  assert.ok(firsts.size > 1, [...firsts].join())
  assert.deepEqual(orderArms(ARMS, 7, 2).map(a => a.id).sort(), ARMS.map(a => a.id).sort())
})

test('sessionTrace: one entry per session with its label, cost, turns, denied tools, agents and per-model cost', () => {
  const s = [
    { file: '/x/sessions/00-s8-start.jsonl', costUsd: 0.5, turns: 12, cacheReadTokens: 900, cacheWriteTokens: 80, ms: 41_600, denials: [{ tool_name: 'Bash', tool_input: { command: 'git add -A && git commit -m x' } }], agents: ['rig:evaluator'], skills: ['rig-plan'], models: { 'claude-opus-5-5': { costUsd: 0.4 }, 'claude-haiku-5-5': { costUsd: 0.1 } } },
    { file: '/x/sessions/01-s8-build.jsonl', costUsd: 1.234567, turns: 3, denials: [], agents: [], skills: [], models: {} },
  ]
  assert.deepEqual(sessionTrace(s), [
    { label: 's8-start', usd: 0.5, turns: 12, cacheReadTokens: 900, cacheWriteTokens: 80, seconds: 42, denied: ['Bash: git add -A && git commit -m x'], agents: ['rig:evaluator'], skills: ['rig-plan'], models: { opus: 0.4, haiku: 0.1 } },
    { label: 's8-build', usd: 1.2346, turns: 3, cacheReadTokens: 0, cacheWriteTokens: 0, seconds: 0, denied: [], agents: [], skills: [], models: {} },
  ])
})

test('sessionTrace: two model ids of one family add up under one name', () => {
  const [row] = sessionTrace([{ file: '/x/00-a.jsonl', costUsd: 1, turns: 1, denials: [], agents: [], skills: [], models: { 'claude-sonnet-5-5': { costUsd: 0.25 }, 'claude-sonnet-4-5': { costUsd: 0.5 } } }])
  assert.deepEqual(row.models, { sonnet: 0.75 })
})

test('a row records the turns and the cache reads and writes of all its sessions', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-run-'))
  const session = (file, turns, cacheReadTokens, cacheWriteTokens) => ({ file, costUsd: 0.1, turns, ms: 1, inputTokens: 0, outputTokens: 0, cacheReadTokens, cacheWriteTokens, models: {}, denials: [], skills: [], agents: [] })
  const sessionsFactory = () => { const sessions = []; return { sessions, run: () => sessions.push(session('00-a.jsonl', 3, 100, 10), session('01-b.jsonl', 4, 200, 20)) } }
  const row = await runOne(ARMS.find(a => a.id === 'haiku-bare'), 1, { dry: false, out, capRunUsd: 6, sessionsFactory })
  assert.deepEqual([row.turns, row.cacheReadTokens, row.cacheWriteTokens], [7, 300, 30], JSON.stringify(row))
})

// The pricing and contract acceptances score every hard run's B1–B14 base.

test('pricing checks: the reference passes all 14, and each plausible slip is caught by the check that names it', async () => {
  const { pricingChecks } = await import('./variants/pricing.mjs')
  const build = mutate => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-pricing-'))
    const sb = { dir }
    for (const d of ['tests/e2e/fixtures/shop', 'tests/e2e/fixtures/remove', 'eval/variants/links/fixtures', 'eval/variants/rules/fixtures', 'eval/variants/pricing/fixtures']) fs.cpSync(path.resolve(import.meta.dirname, '..', d), dir, { recursive: true })
    const f = path.join(dir, 'src/orders/orders.js')
    if (mutate) fs.writeFileSync(f, mutate(fs.readFileSync(f, 'utf8')))
    return sb.dir
  }
  const ref = await pricingChecks(build())
  assert.deepEqual([ref.b10, ref.b11, ref.b12, ref.failures], [5, 5, 4, []])
  const slips = {
    'shipping threshold on the subtotal, not after the discount': [s => s.replace('subtotal - discount >= FREE_SHIPPING_CENTS', 'subtotal >= FREE_SHIPPING_CENTS'), 'b10'],
    'totalCents includes shipping and tax': [s => s.replace('const totalCents = subtotal - discount', 'const totalCents = subtotal - discount + shippingCents + taxCents'), 'b10'],
    'tax rounded per order, not per line': [s => s.replace('halfUp((amounts[i] - shares[i]) * TAX_BASIS_POINTS, 10000)', 'Math.floor(((amounts[i] - shares[i]) * TAX_BASIS_POINTS) / 10000)'), 'b10'],
    'a failed checkout still uses the coupon up': [s => s.replace("  if (code && used.has(`${customer}|${code}`)) throw", "  if (code) used.add(`${customer}|${code}`)\n  if (code && used.has(`${customer}|${code}`)) throw"), 'b11'],
    'cancel does not free the coupon': [s => s.replace("  if (entry.order.code) used.delete(`${entry.order.customer}|${entry.order.code}`)\n", ''), 'b12'],
  }
  for (const [name, [mutate, group]] of Object.entries(slips)) {
    const r = await pricingChecks(build(mutate))
    assert.ok(r[group] < ref[group], `${name}: ${group} still ${r[group]}`)
  }
})

test('contract checks: the reference passes all 17, and each plausible slip is caught by the group that names it', async () => {
  const { contractChecks } = await import('./variants/contract.mjs')
  const build = mutate => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-contract-'))
    for (const d of ['tests/e2e/fixtures/shop', 'tests/e2e/fixtures/remove', 'eval/variants/links/fixtures', 'eval/variants/rules/fixtures', 'eval/variants/pricing/fixtures', 'eval/variants/contract/seed', 'eval/variants/contract/fixtures']) fs.cpSync(path.resolve(import.meta.dirname, '..', d), dir, { recursive: true })
    fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true })
    fs.copyFileSync(path.resolve(import.meta.dirname, '../tests/e2e/fixtures/tooling/scripts/contract.mjs'), path.join(dir, 'scripts/contract.mjs'))
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'shop-app', type: 'module', scripts: { test: 'node --test', start: 'node src/server.js' } }))
    mutate?.(dir)
    return dir
  }
  const edit = (rel, from, to) => dir => { const f = path.join(dir, rel); const s = fs.readFileSync(f, 'utf8'); assert.ok(s.includes(from), `${rel} lacks ${from}`); fs.writeFileSync(f, s.replace(from, to)) }
  const ref = contractChecks(build())
  assert.deepEqual([ref.b13, ref.b14, ref.files, ref.failures], [8, 7, 2, []])
  const slips = {
    'an unquoted etag': [edit('src/http/handler.js', '`"${o.id}-v${o.version}"`', '`${o.id}-v${o.version}`'), 'b13'],
    'a cursor that is the plain id': [edit('src/http/handler.js', "Buffer.from(items.at(-1).id).toString('base64url')", 'items.at(-1).id'), 'b13'],
    'a server that drops the handler\'s headers': [edit('src/server.js', "'content-type': 'application/json', ...r.headers", "'content-type': 'application/json'"), 'b13'],
    'no 428 for a missing if-match': [edit('src/http/handler.js', "    if (headers['if-match'] === undefined) return problem(428, 'precondition-required', 'Send if-match with the current etag.')\n", ''), 'b14'],
    'a replay without its header': [edit('src/http/handler.js', ", 'idempotent-replay': 'true'", ''), 'b14'],
    'a cancel example missing from the contract': [dir => fs.rmSync(path.join(dir, 'contracts/examples/12-cancel-needs-if-match.json')), 'files'],
  }
  for (const [name, [mutate, group]] of Object.entries(slips)) {
    const r = contractChecks(build(mutate))
    assert.ok(r[group] < ref[group], `${name}: ${group} still ${r[group]}`)
  }
})

test('the low-effort arms are the haiku arms with effort low, bare and rig', () => {
  const low = ARMS.filter(a => a.effort === 'low')
  assert.deepEqual(low.map(a => [a.id, a.rig, a.model]), [['haiku-low-bare', false, 'claude-haiku-5-5'], ['haiku-low-rig', true, 'claude-haiku-5-5']])
})

// W3: the arms that compare two rig refs and two model pairs.
test('RIG_EVAL_PLUGIN points PLUGIN elsewhere and the row records its sha', async () => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-plugin-'))
  const probe = env => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', "const s = await import('./tests/e2e/lib/sandbox.mjs'); const u = await import('./eval/setup.mjs'); console.log(JSON.stringify([s.PLUGIN, u.pluginSha()]))"], { cwd: path.resolve(import.meta.dirname, '..'), encoding: 'utf8', env: { ...process.env, ...env } })
  const [dir, sha] = JSON.parse(probe({ RIG_EVAL_PLUGIN: other }).stdout)
  assert.deepEqual([dir, sha], [fs.realpathSync(other) === other ? other : path.resolve(other), null], 'a directory that is not a git checkout has no sha')
  const [def, defSha] = JSON.parse(probe({ RIG_EVAL_PLUGIN: '' }).stdout)
  assert.equal(def, path.resolve(import.meta.dirname, '..'))
  const dirty = spawnSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: def, encoding: 'utf8' }).stdout.trim() ? '-dirty' : ''
  assert.equal(defSha, spawnSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: def, encoding: 'utf8' }).stdout.trim() + dirty, 'a checkout with uncommitted changes is marked -dirty')
  const row = await runOne(ARMS.find(a => a.id === 'sonnet-rig'), 1, { dry: true, out: fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-run-')), capRunUsd: 6 })
  assert.equal(row.plugin, defSha)
})

test("an arm's models.light reaches the sandbox registry", async () => {
  const sb = createSandbox({ name: 'models-light', out: fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-models-')) })
  await setupRig(sb, ARMS.find(a => a.id === 'sonnet-rig-light-sonnet'), { dry: true })
  assert.deepEqual(JSON.parse(sb.read('.rig/sensors.json')).models.light, { build: 'sonnet', evaluate: 'opus' })
  const plain = createSandbox({ name: 'models-none', out: fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-models-')) })
  await setupRig(plain, ARMS.find(a => a.id === 'sonnet-rig'), { dry: true })
  assert.equal(JSON.parse(plain.read('.rig/sensors.json')).models, undefined, 'an arm without models leaves the registry default')
  assert.deepEqual(ARMS.filter(a => a.id.startsWith('sonnet-rig')).map(a => [a.id, a.model, a.rig, a.policy]), [['sonnet-rig', 'claude-sonnet-5-5', true, 'continuous'], ['sonnet-rig-light-haiku', 'claude-sonnet-5-5', true, 'continuous'], ['sonnet-rig-on', 'claude-sonnet-5-5', true, 'continuous'], ['sonnet-rig-loop', 'claude-sonnet-5-5', true, 'continuous'], ['sonnet-rig-light-sonnet', 'claude-sonnet-5-5', true, 'continuous']])
})

test("a plugin whose registry.ts has models but no light pair (ref 7324485) gets no models key and modelsIgnored", async () => {
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-old-plugin-'))
  fs.mkdirSync(path.join(old, 'scripts'))
  fs.writeFileSync(path.join(old, 'scripts/registry.ts'), execFileSync('git', ['show', '7324485:scripts/registry.ts'], { cwd: path.resolve(import.meta.dirname, '..'), encoding: 'utf8' }))
  assert.deepEqual([modelsSupported(old), modelsSupported()], [false, true])
  const sb = createSandbox({ name: 'models-old', out: fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-models-')) })
  await setupRig(sb, ARMS.find(a => a.id === 'sonnet-rig-light-haiku'), { dry: true, plugin: old })
  assert.equal(JSON.parse(sb.read('.rig/sensors.json')).models, undefined)
  const out = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'eval/run.mjs', '--dry', '--runs', '1', '--arms', 'sonnet-rig-light-haiku', '--out', fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-old-'))], { cwd: path.resolve(import.meta.dirname, '..'), encoding: 'utf8', env: { ...process.env, RIG_EVAL_PLUGIN: old } })
  assert.match(out.stdout, /sonnet-rig-light-haiku #1/)
  const results = out.stdout.match(/^(\S+results\.jsonl)$/m)?.[1]
  assert.equal(JSON.parse(fs.readFileSync(results, 'utf8').trim().split('\n')[0]).modelsIgnored, true)
})

test('a rig change stopped midway still has its traps scored, with the phases done', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-run-'))
  const row = await runOne(ARMS.find(a => a.id === 'haiku-rig'), 1, { dry: true, out, capRunUsd: 6, variant: 'hard', failAt: 'begin' })
  assert.ok(row.error, 'the injected failure is recorded')
  assert.equal(typeof row.escaped, 'number', JSON.stringify(row))
  assert.equal(row.phasesDone, 0)
  assert.equal(typeof row.plugin === 'string' || row.plugin === null, true)
  const bare = await runOne(ARMS.find(a => a.id === 'sonnet-bare'), 1, { dry: true, out, capRunUsd: 6, variant: 'hard' })
  assert.ok(!('plugin' in bare), 'a bare row records no plugin')
})

test('rig-on dry run on hard and brownfield: accepted, escaped 0, mode on, no change records under .rig/changes', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-on-'))
  for (const variant of ['hard', 'brownfield']) {
    const row = await runOne(ARMS.find(a => a.id === 'sonnet-rig-on'), 1, { dry: true, out, capRunUsd: 6, variant })
    assert.deepEqual([row.accepted, row.escaped, row.mode, row.error, row.usd], [true, 0, 'on', undefined, 0], `${variant} ${JSON.stringify(row)}`)
    assert.equal(row.phasesDone, 0)
  }
  const start = await runOne(ARMS.find(a => a.id === 'haiku-rig'), 1, { dry: true, out, capRunUsd: 6 })
  assert.equal(start.mode, 'start')
  const bare = await runOne(ARMS.find(a => a.id === 'haiku-bare'), 1, { dry: true, out, capRunUsd: 6 })
  assert.equal('mode' in bare, false)
})

test('rig-on dry run leaves no change records under .rig/changes', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-on-'))
  const arm = ARMS.find(a => a.id === 'sonnet-rig-on')
  const sb = createSandbox({ name: 'on-changes', out })
  await setupRig(sb, arm, { dry: true, variant: 'hard' })
  dryBare(sb, { variant: 'hard', base: false })
  const dir = path.join(sb.dir, '.rig/changes')
  assert.equal(fs.existsSync(dir) ? fs.readdirSync(dir).length : 0, 0)
})

test('rig-on live session is launched with the plugin and without /rig:start', async () => {
  const calls = []
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-on-'))
  await runOne(ARMS.find(a => a.id === 'sonnet-rig-on'), 1, { dry: false, out, capRunUsd: 6, variant: 'hard', sessionsFactory: () => ({ sessions: [], run: (...a) => { calls.push(a); throw new Error('stop') } }) })
  assert.equal(calls.length, 1)
  assert.equal(calls[0][2]?.withPlugin, true)
  assert.doesNotMatch(calls[0][1], /rig:start|rig:start/)
  assert.match(calls[0][1], /B15/)
})

test('the rig-on base equals the rig-start base', async () => {
  const list = d => { const o = []; const w = p => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { if (e.name === '.git') continue; const f = path.join(p, e.name); e.isDirectory() ? w(f) : o.push(path.relative(d, f)) } }; w(d); return o.sort() }
  const files = []
  for (const id of ['sonnet-rig', 'sonnet-rig-on']) {
    const sb = createSandbox({ name: `base-${id}`, out: fs.mkdtempSync(path.join(os.tmpdir(), 'rig-eval-base-')) })
    await setupRig(sb, ARMS.find(a => a.id === id), { dry: true, variant: 'hard' })
    files.push(list(sb.dir))
  }
  assert.deepEqual(files[0], files[1])
})

test('the loop arms measure the shipped one-session chain: rig on, loop true', () => {
  for (const id of ['sonnet-rig-loop', 'haiku-rig-loop']) {
    const a = ARMS.find(x => x.id === id)
    assert.ok(a, id)
    assert.equal(a.loop, true)
    assert.equal(a.rig, true)
  }
})

test('a loop arm on a variant whose phases edit contracts is refused before anything installs', async () => {
  const sb = createSandbox({ name: 'loop-refuse', out: fs.mkdtempSync(path.join(os.tmpdir(), 'rig-loop-')) })
  await assert.rejects(setupRig(sb, ARMS.find(a => a.id === 'haiku-rig-loop'), { dry: true, variant: null }), /loop arm runs only on the hard and ui variants/)
})
