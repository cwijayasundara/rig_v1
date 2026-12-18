import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { RULES, check, applyResults, freezeFor, parse, scenarioHash, shipCheck, behavioursFrom, type Results, type Adjudication } from './intentmap.ts'

const FIX = path.resolve(import.meta.dirname, '../eval/fixtures/intent-map')
const read = (...p: string[]): string => fs.readFileSync(path.join(FIX, ...p), 'utf8')
const rules = (r: { findings: { rule: string }[] }): string[] => r.findings.map(f => f.rule)
const ALL = { C2: true, C3: true, C7: true, C8: true, C9: true }

test('plan-time login map has no findings and every scenario is planned', () => {
  const text = read('login/intent-plan.md')
  assert.deepEqual(check(text, { phase: 'plan' }).findings, [])
  assert.equal(parse(text).scenarios.every(s => s.status === 'planned'), true)
})

test('ship-time login map passes with clause verdicts, rejected mutants and recorded evidence', () => {
  const text = read('login/intent.md')
  const mutants = JSON.parse(read('login/mutants.json')).map((m: { id: string; clause: string }) => ({ id: m.id, clause: m.clause, holds: false }))
  const r = check(text, { phase: 'ship', freeze: JSON.parse(read('login/freeze.json')), clauses: ALL, mutants })
  assert.deepEqual(r.findings, [])
  assert.equal(r.pass, true)
  assert.match(r.receipt, /R1 formal: C2 holds \(unstated\), C3 holds \(unstated\)/)
  assert.match(r.receipt, /T1 empirical: E1 evidence @ 8b8b70f, E2 evidence @ 8b8b70f \(evidence, not proof\)/)
  assert.match(r.receipt, /N1 not promised: Login finishes/)
})

test('the committed freeze is the scenario hash of the approved text', () => {
  assert.deepEqual(JSON.parse(read('login/freeze.json')), freezeFor(read('login/intent.md')))
  const s = parse(read('login/intent.md')).scenarios[0]
  assert.equal(scenarioHash(s!),freezeFor(read('login/intent.md')).E1)
})

test('a said sentence with no row is unmapped-said, and one-way both-ways is refused', () => {
  assert.ok(rules(check(read('cases/gap.md'), { phase: 'plan' })).includes('unmapped-said'))
  assert.ok(rules(check(read('cases/one-way.md'), { phase: 'plan' })).includes('both-ways'))
})

test('early result, stale scenario, vacuous clause, missing mutant and prune each fail', () => {
  assert.ok(rules(check(read('login/intent-plan.md').replace('status: planned', 'status: pass'), { phase: 'plan' })).includes('empirical-early'))
  const ship = read('login/intent.md')
  const freeze = freezeFor(ship); freeze.E1 = 'deadbeef'
  assert.ok(rules(check(ship, { phase: 'ship', freeze, clauses: ALL, mutants: [] })).includes('stale-scenario'))
  const clauses = parse(ship).clauses
  assert.ok(rules(check(ship, { phase: 'ship', freeze: freezeFor(ship), clauses: ALL, mutants: clauses.map(c => ({ id: 'noop', clause: c.id, holds: true })) })).includes('vacuous'))
  assert.ok(rules(check(ship, { phase: 'ship', freeze: freezeFor(ship), clauses: ALL, mutants: [] })).includes('unmutated'))
  assert.ok(rules(check(ship, { phase: 'ship', freeze: freezeFor(ship), clauses: { ...ALL, C2: false }, mutants: clauses.map(c => ({ id: c.id, clause: c.id, holds: false })), tests: [read('cases/prune.py')] })).includes('prune'))
  assert.ok(rules(check(ship, { phase: 'ship', freeze: freezeFor(ship), clauses: { ...ALL, C2: false }, mutants: [] })).includes('formal-failed'))
})

test('parity: the port returns the oracle rule list on the fixtures', async () => {
  const oracle = await import(pathToFileURL(path.join(FIX, '../../intent-map.mjs')).href)
  for (const [file, phase] of [['login/intent-plan.md', 'plan'], ['cases/gap.md', 'plan'], ['cases/one-way.md', 'plan'], ['cases/silent-one-way.md', 'plan']] as const) {
    const text = read(file)
    assert.deepEqual(rules(check(text, { phase })), rules(oracle.check(text, { phase })), file)
  }
})

test('crlf: a Windows line ending parses the same as a newline', () => {
  const text = read('login/intent-plan.md').replace(/\n/g, '\r\n')
  assert.deepEqual(check(text, { phase: 'plan' }).findings, [])
})

test('applyResults merges recorded results into planned scenarios', () => {
  const plan = read('login/intent-plan.md')
  const shipText = read('login/intent.md')
  const results = Object.fromEntries(parse(shipText).scenarios.map(s => [s.id, { status: s.status, command: s.command, commit: s.commit }]))
  const merged = applyResults(plan, { ...results, E99: { status: 'pass', command: 'x', commit: 'abc1234' } })
  assert.deepEqual(parse(merged).scenarios, parse(shipText).scenarios)
  assert.deepEqual(freezeFor(merged), freezeFor(plan))
  const noCommit = applyResults(plan, { E1: { status: 'pass', command: 'x' }, E2: { status: 'planned' } })
  const r = check(noCommit, { phase: 'ship', clauses: ALL, mutants: [] })
  assert.ok(rules(r).includes('empirical-unrecorded'))
  assert.ok(rules(r).includes('empirical-open'))
})

const good = (ok = true) => JSON.stringify({ clauses: ALL, mutants: ['C2', 'C3', 'C7', 'C8', 'C9'].map(clause => ({ id: `m-${clause}`, clause, holds: !ok })) })
const withCmd = (text: string): string => text.replace('## Not promised', '## Formal command\npython3 formal.py\n\n## Not promised')
const recorded = (): Results => Object.fromEntries(parse(read('login/intent.md')).scenarios.map(s => [s.id, { status: s.status!, command: s.command, commit: s.commit }]))
const ship = (over: Partial<Parameters<typeof shipCheck>[0]> = {}) => shipCheck({ text: withCmd(read('login/intent-plan.md')), results: recorded(), freeze: JSON.parse(read('login/freeze.json')), tests: [], run: () => ({ exit: 0, tail: `noise\n${good()}` }), ...over })

test('shipCheck: planned map plus recorded results plus a good formal verdict has no findings', () => {
  assert.deepEqual(ship().findings, [])
})

test('shipCheck fails closed: no command, non-zero exit, invalid JSON and a vacuous mutant are formal-failed or vacuous', () => {
  assert.ok(rules(shipCheck({ text: read('login/intent-plan.md'), results: recorded(), tests: [], run: () => ({ exit: 0, tail: good() }) })).includes('formal-failed'))
  assert.ok(rules(ship({ run: () => ({ exit: 1, tail: good() }) })).includes('formal-failed'))
  assert.ok(rules(ship({ run: () => ({ exit: 0, tail: 'not json' }) })).includes('formal-failed'))
  assert.ok(rules(ship({ run: () => ({ exit: 0, tail: good(false) }) })).includes('vacuous'))
})

test('shipCheck: open scenario, a pass with no commit, and a prune test are each reported', () => {
  assert.ok(rules(ship({ results: {} })).includes('empirical-open'))
  assert.ok(rules(ship({ results: { E1: { status: 'pass', command: 'x' }, E2: { status: 'pass', command: 'x', commit: 'abc1234' } } })).includes('empirical-unrecorded'))
  assert.ok(rules(ship({ tests: [read('cases/prune.py')] })).includes('prune'))
})

test('behavioursFrom lists each said sentence with its id, words and kind', () => {
  assert.equal(behavioursFrom(parse(read('login/intent-plan.md'))), [
    '- S1: You only get a token with the right password. (formal C2, C3)',
    '- S2: Only admin accounts get admin tokens. (formal C7, C8)',
    '- S3: Email wins when both an email and a username are sent. (formal C9)',
  ].join('\n'))
})

test('review: a scenario recorded as fail blocks ship, and a test naming a C-looking token outside the map is not pruned', () => {
  assert.ok(rules(ship({ results: { E1: { status: 'fail', command: 'x', commit: 'abc1234' }, E2: { status: 'pass', command: 'x', commit: 'abc1234' } } })).includes('empirical-open'))
  assert.deepEqual(rules(ship({ tests: ['def test_sku():\n    assert sku == "C12"\n'] })), [])
  assert.ok(rules(ship({ tests: ['# proves C2\n'] })).includes('prune'))
})

// Wave 1, item 8: every mutant of a clause is read, not only the last.
const SHIP = read('login/intent.md')
const killed = (id: string, clause: string): { id: string; clause: string; holds: boolean } => ({ id, clause, holds: false })
const rejectedAll = ['C2', 'C3', 'C7', 'C8', 'C9'].map(c => killed(`m-${c}`, c))
const shipWith = (mutants: { id: string; clause: string; holds: boolean }[], extra = {}): ReturnType<typeof check> => check(SHIP, { phase: 'ship', freeze: freezeFor(SHIP), clauses: ALL, mutants, ...extra })

test('two mutants for one clause: a surviving second one is vacuous even when the first is rejected', () => {
  const r = shipWith([...rejectedAll, { id: 'm-C2-late', clause: 'C2', holds: true }])
  assert.deepEqual(rules(r), ['vacuous'])
  assert.match(r.findings[0]!.detail, /m-C2-late/)
})

test('a duplicate mutant id is formal-failed, and only a clause with zero mutants is unmutated', () => {
  const dup = shipWith([...rejectedAll, killed('m-C2', 'C2')])
  assert.deepEqual(rules(dup), ['formal-failed'])
  assert.match(dup.findings[0]!.detail, /duplicate mutant id m-C2/)
  const none = shipWith(rejectedAll.filter(m => m.clause !== 'C3'))
  assert.deepEqual(rules(none), ['unmutated'])
  assert.match(none.findings[0]!.detail, /C3/)
})

test('the receipt lists each planted bug of a formal row', () => {
  const r = shipWith([...rejectedAll, killed('m-C2-b', 'C2')])
  assert.match(r.receipt, /R1 formal: C2 holds \(unstated\), C3 holds \(unstated\) \(planted: m-C2 rejected, m-C3 rejected, m-C2-b rejected\)/)
})

// Wave 1, item 1: a surviving mutant can be adjudicated; only a non-bug with a named approver and a reason clears it.
const survivor = [...rejectedAll.filter(m => m.clause !== 'C2'), { id: 'm1', clause: 'C2', holds: true }]
const adjudicated = (a: Partial<Adjudication>): ReturnType<typeof check> => shipWith(survivor, { adjudications: { m1: { verdict: 'non-bug', because: 'commutes', by: 'Ana', clause: 'C2', ...a } } })

test('a non-bug adjudication with a by and a reason clears the survivor and the receipt says so', () => {
  const r = adjudicated({})
  assert.deepEqual(r.findings, [])
  assert.match(r.receipt, /m1 adjudicated non-bug: commutes/)
})

test('clause-vacuous, a missing by, a missing reason, or an unrelated id leave the survivor vacuous', () => {
  assert.deepEqual(rules(adjudicated({ verdict: 'clause-vacuous' })), ['vacuous'])
  assert.deepEqual(rules(adjudicated({ by: ' ' })), ['vacuous'])
  assert.deepEqual(rules(adjudicated({ because: '' })), ['vacuous'])
  // keyed by clause too: an id reused for another clause, or an adjudication with no clause (an old file), clears nothing
  assert.deepEqual(rules(adjudicated({ clause: 'C3' })), ['vacuous'])
  assert.deepEqual(rules(adjudicated({ clause: undefined })), ['vacuous'])
  assert.deepEqual(rules(shipWith(survivor, { adjudications: { other: { verdict: 'non-bug', because: 'x', by: 'Ana', clause: 'C2' } } })), ['vacuous'])
})

test('an adjudication does not suppress a different surviving mutant of the same clause', () => {
  const r = shipWith([...survivor, { id: 'm2', clause: 'C2', holds: true }], { adjudications: { m1: { verdict: 'non-bug', because: 'commutes', by: 'Ana', clause: 'C2' } } })
  assert.deepEqual(rules(r), ['vacuous'])
  assert.match(r.findings[0]!.detail, /m2/)
})

// Wave 1, item 6: a pass must be backed by a line of the run ledger.
const backed = (): Results => Object.fromEntries(Object.entries(recorded()).map(([id, r], i) => [id, { ...r, run: `r${i + 1}` }]))
const ledgerOf = (results: Results): { id?: string; cmd: string; exit: number; commit?: string; scenario?: string }[] => Object.entries(results).map(([id, r]) => ({ id: r.run, cmd: r.command!, exit: 0, commit: r.commit, scenario: id }))
const shipBacked = (results: Results, runs: ReturnType<typeof ledgerOf>): ReturnType<typeof ship> => ship({ results, runs })

test('result-unbacked: a pass with a matching ledger line is clean', () => {
  const results = backed()
  assert.deepEqual(shipBacked(results, ledgerOf(results)).findings, [])
})

test('result-unbacked: a missing run id, an unknown run id, another command, a failed run, another commit and an empty ledger each fail the scenario', () => {
  const results = backed()
  const ledger = ledgerOf(results)
  const one = (r: ReturnType<typeof ship>): string[] => r.findings.filter(f => f.rule === 'result-unbacked').map(f => f.detail)
  const { run: _dropped, ...noRun } = results.E1!
  assert.equal(one(shipBacked({ ...results, E1: noRun }, ledger)).length, 1)
  assert.equal(one(shipBacked({ ...results, E1: { ...results.E1!, run: 'r99' } }, ledger)).length, 1)
  assert.equal(one(shipBacked(results, ledger.map(l => l.id === 'r1' ? { ...l, cmd: 'something else' } : l))).length, 1)
  assert.equal(one(shipBacked(results, ledger.map(l => l.id === 'r1' ? { ...l, exit: 1 } : l))).length, 1)
  assert.equal(one(shipBacked(results, ledger.map(l => l.id === 'r1' ? { ...l, commit: 'deadbee' } : l))).length, 1)
  const empty = one(shipBacked(results, []))
  assert.equal(empty.length, 2)
  assert.match(empty[0]!, /E1/)
})

test('result-unbacked: a pass cannot borrow another scenario\'s run, nor an older run once a newer one exists for the scenario', () => {
  const results = backed()
  const ledger = ledgerOf(results)
  const borrowed = { ...results, E2: { ...results.E1! } }
  assert.deepEqual(rules(shipBacked(borrowed, ledger)), ['result-unbacked'])
  const newer = [...ledger, { id: 'r9', cmd: results.E1!.command!, exit: 1, commit: results.E1!.commit, scenario: 'E1' }]
  assert.deepEqual(rules(shipBacked(results, newer)), ['result-unbacked'])
})

test('result-unbacked is a reserved sensor id and a ledger that is not passed is not checked (the pure oracle path)', () => {
  assert.ok(RULES.includes('result-unbacked'))
  assert.deepEqual(ship().findings, [])
})

// Wave 2, item 3: the formal checker must reach source this change edited.
test('formal-targets-diff: no changed source among the formal targets fails; one passes; no targets argument skips the rule', () => {
  const t = (files: string[], diffSource: string[]) => ship({ targets: { files, diffSource } })
  const hit = t(['lib/copy.py'], ['src/auth.py']).findings.filter(f => f.rule === 'formal-targets-diff')
  assert.equal(hit.length, 1)
  assert.match(hit[0]!.detail, /python3 formal\.py/)
  assert.deepEqual(rules(t([], ['src/auth.py'])).filter(r => r === 'formal-targets-diff'), ['formal-targets-diff'])
  assert.deepEqual(t(['src/auth.py'], ['src/auth.py', 'src/other.py']).findings, [])
  assert.deepEqual(ship().findings, [])
  assert.ok(RULES.includes('formal-targets-diff'))
})

// Wave 2, item 5: a one-way decision is said, not silent.
test('one-way-unjustified: a formal row with no decision, an empty reason or an unknown decision fails; a stated reason and both-ways pass', () => {
  const silent = read('cases/silent-one-way.md')
  const one = (text: string): string[] => rules(check(text, { phase: 'plan' })).filter(r => r === 'one-way-unjustified')
  assert.deepEqual(one(silent), ['one-way-unjustified'])
  const withDecision = (d: string, text = silent): string => text.replace('## Decisions\n', `## Decisions\n${d}\n`).replace('said S1. kind', 'said S1. decision D2. kind')
  assert.deepEqual(one(withDecision('- D2: one-way-because:')), ['one-way-unjustified'])
  assert.deepEqual(one(silent.replace('said S1. kind', 'said S1. decision D9. kind')), ['one-way-unjustified'])
  assert.deepEqual(one(withDecision('- D2: one-way-because: the words only say which role an admin gets')), [])
  assert.deepEqual(one(read('login/intent-plan.md')), [])
})

// Wave 2, item 4: every symbol a formal clause leans on is named in ## Trusted with a pin, or is an empirical scenario's subject.
const trusted = (clause: string, section = ''): string => read('cases/silent-one-way.md').replace('## Decisions\n', '## Decisions\n- D2: one-way-because: only the admin role is promised\n').replace('said S1. kind', 'said S1. decision D2. kind').replace('The admin role only for a username with no email sent.', clause).replace('## Not promised', `${section}## Not promised`)
const unpinned = (text: string): string[] => check(text, { phase: 'plan' }).findings.filter(f => f.rule === 'trusted-unpinned').map(f => f.detail)

test('trusted-unpinned: an unnamed backticked symbol, an entry with no pin, and a scenario-covered symbol', () => {
  const clause = 'The admin role only when `lookup()` finds an admin row.'
  const named = unpinned(trusted(clause))
  assert.equal(named.length, 1)
  assert.match(named[0]!, /lookup/)
  assert.deepEqual(unpinned(trusted(clause, '## Trusted\n- lookup: returns the row for the named account. pin: pytest -q tests/test_lookup.py\n\n')), [])
  assert.equal(unpinned(trusted(clause, '## Trusted\n- lookup: returns the row for the named account.\n\n')).length, 1)
  assert.equal(unpinned(trusted(clause, '## Trusted\n- lookup: returns the row. pin: \n\n')).length, 1)
  assert.deepEqual(unpinned(trusted('The admin role only for a username with no email sent.')), [])
  // a backticked literal is a value, not a dependency: only `name()` is
  assert.deepEqual(unpinned(trusted('The `admin` role only when the email is `None` and the flag is `true`.')), [])
  const scenario = '## Empirical\n### E1\ntitle: lookup answers for the named account\ngiven: g\nwhen: w\nthen: t\nstatus: planned\n\n'
  assert.deepEqual(unpinned(trusted(clause).replace('## Empirical\n', scenario)), [])
  assert.ok(RULES.includes('trusted-unpinned'))
  assert.deepEqual(parse(trusted(clause, '## Trusted\n- lookup: returns the row. pin: pytest -q\n\n')).trusted, [{ name: 'lookup', contract: 'returns the row', pin: 'pytest -q' }])
})

test('trusted-unpinned: the login map names lookup, signer, clock and check_password, each pinned', () => {
  const login = parse(read('login/intent-plan.md'))
  assert.deepEqual(login.trusted.map(t => t.name).sort(), ['check_password', 'clock', 'lookup', 'signer'])
  assert.equal(login.trusted.every(t => t.pin), true)
})

test('review fixes: a Trusted name may be dotted, a contract may mention pin:, and the oracle reads CRLF', async () => {
  const text = trusted('The admin role only when `jwt.sign()` accepts it.', '## Trusted\n- jwt.sign: maps. pin: x. pin: pytest -q\n\n')
  assert.deepEqual(unpinned(text), [])
  assert.deepEqual(parse(text).trusted, [{ name: 'jwt.sign', contract: 'maps. pin: x', pin: 'pytest -q' }])
  const oracle = await import(pathToFileURL(path.join(FIX, '../../intent-map.mjs')).href)
  assert.deepEqual(oracle.parse(text.replace(/\n/g, '\r\n')).trusted, oracle.parse(text).trusted)
})

// Wave 3, item 7: an optional sampled-evidence tier between scenarios and the formal command.
const withProp = (line = 'node prop.mjs'): string => `${withCmd(read('login/intent-plan.md'))}\n## Property command\n${line}\n`
const shipProp = (propExit: number, text = withProp()): ReturnType<typeof ship> => ship({ text, run: cmd => cmd === 'node prop.mjs' ? { exit: propExit, tail: 'properties checked' } : { exit: 0, tail: good() } })

test('property command: exit 0 passes with the sampled label, non-zero is property-failed, an empty section is property-failed, no section is silent', () => {
  const ok = shipProp(0)
  assert.deepEqual(ok.findings, [])
  assert.match(ok.receipt, /- property: pass \(evidence, sampled, not exhaustive\)/)
  assert.doesNotMatch(ok.receipt.split('\n').find(l => l.includes('property'))!, /proof/)
  const bad = shipProp(1)
  assert.deepEqual(rules(bad), ['property-failed'])
  assert.match(bad.receipt, /- property: fails/)
  assert.deepEqual(rules(shipProp(0, withProp(''))), ['property-failed'])
  assert.deepEqual(ship().findings, [])
  assert.doesNotMatch(ship().receipt, /property/)
  assert.ok(RULES.includes('property-failed'))
})

// Evidence labels (design 2026-11-29): a verdict says how strong it is; a checker that says nothing is "unstated", not blocked.
const labelled = (evidence?: unknown): ReturnType<typeof shipCheck> => shipCheck({
  text: SHIP.replace('## Not promised', '## Formal command\nnode f.mjs\n\n## Not promised'), results: {}, freeze: undefined, tests: [],
  run: () => ({ exit: 0, tail: JSON.stringify({ clauses: ALL, mutants: rejectedAll, ...(evidence ? { evidence } : {}) }) }),
})

test('the receipt says what kind of evidence each holding clause has; no label reads unstated and does not block', () => {
  const r = labelled({ C2: { method: 'sampled', bound: '500\ncases' }, C3: { method: 'proof' } })
  assert.match(r.receipt, /C2 holds \(sampled: 500 cases\), C3 holds \(proof\)/)
  const none = labelled()
  assert.match(none.receipt, /C2 holds \(unstated\)/)
  assert.deepEqual(rules(none).filter(x => x === 'formal-failed'), [])
})

test('an evidence method rig does not know is formal-failed, and is not printed as a method', () => {
  const r = labelled({ C2: { method: 'trust-me' } })
  assert.ok(r.findings.some(f => f.rule === 'formal-failed' && /C2.*trust-me/.test(f.detail)))
  assert.doesNotMatch(r.receipt, /holds \(trust-me/)
})
