import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createSessions } from './live.mjs'

// A fake sandbox whose `claude` prints whatever the test says and records the budget flag it was given.
const fakeSb = stdout => {
  const calls = []
  return { calls, run: (cmd, args) => { calls.push(args); return { status: 0, stdout, stderr: '' } } }
}
const out = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rig-live-test-'))
const result = cost => JSON.stringify({ type: 'result', is_error: false, total_cost_usd: cost, num_turns: 1, duration_ms: 1, permission_denials: [] })

test('final review: a cap that is not a positive number is refused', () => {
  for (const bad of [NaN, 0, -1, "abc"]) assert.throws(() => createSessions({ sb: fakeSb(result(0)), out: out(), capUsd: bad }), /cap/)
})

test('final review: a session with no result event counts its whole budget as spent', () => {
  const sb = fakeSb('{"type":"assistant","message":{"content":[]}}')
  const s = createSessions({ sb, out: out(), capUsd: 6 })
  s.run('a', 'x')
  assert.equal(s.sessions[0].costUsd, 6)
  assert.throws(() => s.run('b', 'y'), /spend cap/)
})

test('a session that reports its cost is counted at that cost, and the next budget shrinks', () => {
  const sb = fakeSb(result(1.5))
  const s = createSessions({ sb, out: out(), capUsd: 6 })
  s.run('a', 'x')
  s.run('b', 'y')
  const budget = args => args[args.indexOf('--max-budget-usd') + 1]
  assert.equal(budget(sb.calls[0]), '6.00')
  assert.equal(budget(sb.calls[1]), '4.50')
})

import { liveDriver } from './live.mjs'

test('begin(): when /rig:start ends before creating a change, it continues with the skill invocation itself (plain text loses the skill\'s allowed tools)', async () => {
  const prompts = []
  const sb = {
    run: (cmd, args) => { prompts.push({ prompt: args[1], cont: args.includes('--continue') }); return { status: 0, stdout: result(0.1), stderr: '' } },
    sdlc: () => ({ status: 0, stdout: JSON.stringify({ active: prompts.length >= 3 ? 'c' : null }), stderr: '' }),
  }
  const sessions = createSessions({ sb, out: out(), capUsd: 6 })
  const slug = await liveDriver(sb, { id: 'PX', prompt: '/rig:start do the thing' }, { sessions }).begin()
  assert.equal(slug, 'c')
  assert.deepEqual(prompts.map(p => p.prompt), ['/rig:start do the thing', '/rig:start do the thing', '/rig:start do the thing'])
  assert.deepEqual(prompts.map(p => p.cont), [false, true, true])
})

test('begin(): a change that /rig:start created and carried through to pr in one turn counts as created, with no continuation', async () => {
  const prompts = []
  const sb = {
    run: (cmd, args) => { prompts.push(args[1]); return { status: 0, stdout: result(0.1), stderr: '' } },
    sdlc: () => ({ status: 0, stdout: JSON.stringify({ active: null, changes: prompts.length ? [{ slug: 'old', status: 'review' }, { slug: 'new', status: 'review' }] : [{ slug: 'old', status: 'review' }] }), stderr: '' }),
  }
  const sessions = createSessions({ sb, out: out(), capUsd: 6 })
  const slug = await liveDriver(sb, { id: 'PX', prompt: '/rig:start do the thing' }, { sessions }).begin()
  assert.equal(slug, 'new')
  assert.equal(prompts.length, 1)
})

import { PLUGIN } from '../lib/sandbox.mjs'

test('headless sessions carry the template allow rules and env on --settings: -p never trusts the workspace, so the same rules in .claude/settings.json are ignored', () => {
  const sb = fakeSb(result(0))
  createSessions({ sb, out: out(), capUsd: 6 }).run('a', 'x')
  const args = sb.calls[0]
  const inline = JSON.parse(args[args.indexOf('--settings') + 1])
  const template = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'templates/settings.json'), 'utf8'))
  assert.deepEqual(inline, { permissions: { allow: template.permissions.allow }, env: template.env })
  assert.equal(inline.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS, '1', 'subagents return before the headless turn ends')
  assert.ok(inline.permissions.allow.some(r => r.startsWith('Bash(node ') && r.includes('sdlc.ts')))
})

test('final review: build() retries with /rig:build when the first turn stops short of review; /rig:start never builds', async () => {
  const prompts = []
  const sb = {
    run: (cmd, args) => { prompts.push({ prompt: args[1], cont: args.includes('--continue') }); return { status: 0, stdout: result(0.1), stderr: '' } },
    sdlc: () => ({ status: 0, stdout: JSON.stringify({ changes: [{ slug: 'c', status: 'build' }] }), stderr: '' }),
  }
  const sessions = createSessions({ sb, out: out(), capUsd: 6 })
  const d = liveDriver(sb, { id: 'PX', prompt: '/rig:start x' }, { sessions })
  await d.plan('c')
  await d.build('c')
  assert.deepEqual(prompts.map(p => p.prompt.split(' ')[0]), ['/rig:plan', '/rig:build', '/rig:build'])
  assert.ok(prompts.every(p => p.cont))
})

import { readSession, totals } from '../assert/process.mjs'

test('a session records its input and output tokens from the result event, cache included', () => {
  const dir = out()
  const f = path.join(dir, 's.jsonl')
  fs.writeFileSync(f, JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 0.5, num_turns: 3, duration_ms: 10, permission_denials: [], usage: { input_tokens: 100, cache_creation_input_tokens: 20, cache_read_input_tokens: 300, output_tokens: 50 } }) + '\n')
  const s = readSession(f)
  assert.equal(s.inputTokens, 420)
  assert.equal(s.outputTokens, 50)
  assert.deepEqual([totals([s, s]).inputTokens, totals([s, s]).outputTokens], [840, 100])
})

test('final review (6): an eval session can add allow rules and env on top of the template', () => {
  const sb = fakeSb(result(0))
  createSessions({ sb, out: out(), capUsd: 6, allow: ['Bash(npm *)'], env: { CLAUDE_CODE_SUBAGENT_MODEL: 'claude-haiku-5-5' } }).run('a', 'x')
  const args = sb.calls[0]
  const inline = JSON.parse(args[args.indexOf('--settings') + 1])
  assert.ok(inline.permissions.allow.includes('Bash(npm *)'))
  assert.ok(inline.permissions.allow.some(r => /sdlc\.ts/.test(r)), 'the template rules stay')
  assert.equal(inline.env.CLAUDE_CODE_SUBAGENT_MODEL, 'claude-haiku-5-5')
})

test('final review (6): tokens and cost per model come from modelUsage when the result has it (subagents included)', () => {
  const f = path.join(out(), 's.jsonl')
  fs.writeFileSync(f, JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 1, num_turns: 2, duration_ms: 5, permission_denials: [], usage: { input_tokens: 1, output_tokens: 1 },
    modelUsage: { 'claude-haiku-5-5': { inputTokens: 100, cacheReadInputTokens: 50, cacheCreationInputTokens: 10, outputTokens: 20, costUSD: 0.2 }, 'claude-opus-5-5': { inputTokens: 40, outputTokens: 5, costUSD: 0.8 } } }) + '\n')
  const s = readSession(f)
  assert.deepEqual([s.inputTokens, s.outputTokens], [200, 25])
  assert.deepEqual(Object.keys(totals([s, s]).models).sort(), ['claude-haiku-5-5', 'claude-opus-5-5'])
  assert.equal(totals([s, s]).models['claude-opus-5-5'].costUsd, 1.6)
})

test('answer(): the person\'s reply tells the model to take its recommended default, record it under Decisions, and clear Open questions, and carries the open questions', async () => {
  const prompts = []
  const sessions = { sessions: [], run: (label, prompt, o) => { prompts.push({ label, prompt, o }); return {} } }
  const d = liveDriver({ sdlc: () => ({ stdout: '{}' }) }, { id: 'S3' }, { sessions })
  await d.answer('c', 'resolve the open question(s) first\n  - spec.md: which file?')
  assert.equal(prompts.length, 1)
  assert.equal(prompts[0].prompt.split(' ')[0], '/rig:plan', 'the skill invocation itself, so its allowed tools apply')
  assert.match(prompts[0].prompt, /recommend[\s\S]*## Decisions[\s\S]*## Open questions[\s\S]*none/)
  assert.match(prompts[0].prompt, /which file\?/)
  assert.equal(prompts[0].o.cont, true)
})

test('build(): when the build stops asking the person to re-approve a plan it changed, the driver re-approves as the person would and builds on', async () => {
  const calls = []
  const state = { status: 'approve' }
  const sb = {
    run: () => ({ status: 0, stdout: result(0.1), stderr: '' }),
    read: () => '# Plan\n\n## Decisions\n- test/shop.test.js B3 gains href. Needs re-approval.\n\n## Open questions\nnone\n',
    sdlc: (args, o = {}) => {
      calls.push(['sdlc', args[0], Boolean(o.human)])
      if (args[0] === 'approve') { state.status = 'build'; return { status: 0, stdout: 'approved', stderr: '' } }
      return { status: 0, stdout: JSON.stringify({ changes: [{ slug: 'c', status: state.status }] }), stderr: '' }
    },
  }
  const sessions = { sessions: [], run: (label, prompt) => { calls.push(['session', label, prompt.split(' ')[0]]); if (label.endsWith('build-2') && state.status === 'build') state.status = 'review'; return {} } }
  const d = liveDriver(sb, { id: 'S9' }, { sessions })
  await d.build('c')
  assert.ok(calls.some(c => c[0] === 'sdlc' && c[1] === 'approve' && c[2] === true), 'a person approves')
  assert.deepEqual(calls.filter(c => c[0] === 'session').map(c => c[1]), ['S9-build', 'S9-build-2'])
  assert.equal(d.reapproved, 1)
  assert.match(d.reapprovalNotes[0], /test\/shop\.test\.js B3 gains href/, 'what the stand-in approved is recorded')
})

test('build(): a re-approval the harness refuses stops the run with the reason instead of building on an unapproved plan', async () => {
  const sb = { read: () => '', sdlc: args => (args[0] === 'approve' ? { status: 1, stdout: '', stderr: 'resolve the open question(s) first' } : { status: 0, stdout: JSON.stringify({ changes: [{ slug: 'c', status: 'approve' }] }), stderr: '' }) }
  const calls = []
  const d = liveDriver(sb, { id: 'S9' }, { sessions: { sessions: [], run: label => { calls.push(label); return {} } } })
  await assert.rejects(d.build('c'), /re-approval refused: resolve the open question/)
  assert.deepEqual(calls, ['S9-build'], 'no second build session')
})

test('build(): a change already in review is not re-approved', async () => {
  const sb = { sdlc: (args) => (args[0] === 'approve' ? { status: 1, stdout: '', stderr: 'unexpected' } : { status: 0, stdout: JSON.stringify({ changes: [{ slug: 'c', status: 'review' }] }), stderr: '' }) }
  const d = liveDriver(sb, { id: 'S9' }, { sessions: { sessions: [], run: () => ({}) } })
  await d.build('c')
  assert.equal(d.reapproved, 0)
})

// `claude -p --continue` resumes the previous conversation, and the result event it prints carries that conversation's running total.
const cumulative = (cost, models) => JSON.stringify({ type: 'result', is_error: false, total_cost_usd: cost, num_turns: 1, duration_ms: 1, permission_denials: [],
  modelUsage: Object.fromEntries(Object.entries(models).map(([m, [usd, cacheRead, out = 0]]) => [m, { inputTokens: 0, outputTokens: out, cacheReadInputTokens: cacheRead, cacheCreationInputTokens: 0, costUSD: usd }])) })
const sequenceSb = outputs => { const calls = []; return { calls, run: (cmd, args) => { calls.push(args); return { status: 0, stdout: outputs[calls.length - 1], stderr: '' } } } }

test('a continued session is counted at what it added, not at the conversation\'s running total', () => {
  const sb = sequenceSb([
    cumulative(0.2, { 'claude-haiku-5-5': [0.2, 1000, 50] }),
    cumulative(0.5, { 'claude-haiku-5-5': [0.3, 2500, 120], 'claude-opus-5-5': [0.2, 400, 30] }),
    cumulative(0.6, { 'claude-haiku-5-5': [0.3, 2600, 130], 'claude-opus-5-5': [0.3, 900, 80] }),
  ])
  const s = createSessions({ sb, out: out(), capUsd: 6 })
  s.run('start', 'x')
  s.run('plan', 'y', { cont: true })
  s.run('build', 'z', { cont: true })
  assert.deepEqual(s.sessions.map(x => Number(x.costUsd.toFixed(6))), [0.2, 0.3, 0.1])
  const t = totals(s.sessions)
  assert.equal(Number(t.costUsd.toFixed(6)), 0.6)
  assert.equal(t.models['claude-opus-5-5'].costUsd, 0.3)
  assert.equal(t.models['claude-haiku-5-5'].costUsd, 0.3)
  assert.equal(t.inputTokens, 2600 + 900)
  assert.equal(t.outputTokens, 130 + 80)
  assert.deepEqual(s.sessions.map(x => x.outputTokens), [50, 70 + 30, 10 + 50])
  assert.deepEqual(s.sessions.map(x => x.cacheReadTokens), [1000, 1500 + 400, 100 + 500])
  assert.deepEqual([t.cacheReadTokens, t.cacheWriteTokens, t.models['claude-opus-5-5'].cacheReadTokens], [2600 + 900, 0, 900])
})

test('a session that does not continue starts a new total, and a continued one that reports less than before is a restart, counted whole', () => {
  const sb = sequenceSb([
    cumulative(0.4, { 'claude-haiku-5-5': [0.4, 4000] }),
    cumulative(0.1, { 'claude-haiku-5-5': [0.1, 1000] }),
    cumulative(0.3, { 'claude-haiku-5-5': [0.3, 3000] }),
    cumulative(0.05, { 'claude-haiku-5-5': [0.05, 500] }),
  ])
  const s = createSessions({ sb, out: out(), capUsd: 6 })
  s.run('a', 'x')
  s.run('b', 'y') // not continued: a new conversation, so a's total is not taken off
  s.run('c', 'z', { cont: true })
  s.run('d', 'w', { cont: true }) // reports less than c's 0.3: the conversation restarted, counted whole
  assert.deepEqual(s.sessions.map(x => Number(x.costUsd.toFixed(6))), [0.4, 0.1, 0.2, 0.05])
})

test('the spend cap and the next budget follow what was spent, not the running totals', () => {
  const sb = sequenceSb([cumulative(1, { 'claude-haiku-5-5': [1, 100] }), cumulative(1.5, { 'claude-haiku-5-5': [1.5, 200] }), cumulative(2, { 'claude-haiku-5-5': [2, 300] })])
  const s = createSessions({ sb, out: out(), capUsd: 3 })
  s.run('a', 'x'); s.run('b', 'y', { cont: true })
  const budget = args => args[args.indexOf('--max-budget-usd') + 1]
  s.run('c', 'z', { cont: true })
  assert.equal(budget(sb.calls[2]), '1.50') // 3 - 1.5 spent; summing the running totals would say 3 - 2.5
})

const crashed = '{"type":"assistant","message":{"content":[]}}'

test('a session that crashed in the middle of a conversation does not hide the earlier ones: the next is counted against the last that reported', () => {
  const sb = sequenceSb([cumulative(1, { 'claude-haiku-5-5': [1, 100] }), crashed, cumulative(2.5, { 'claude-haiku-5-5': [2.5, 300] })])
  const s = createSessions({ sb, out: out(), capUsd: 20 })
  s.run('a', 'x'); s.run('b', 'y', { cont: true }); s.run('c', 'z', { cont: true })
  assert.deepEqual(s.sessions.map(x => Number(x.costUsd.toFixed(6))), [1, 6, 1.5]) // the crashed one is charged its whole budget
})

test('a crashed session that started a conversation ends the one before it: the next continued session is counted whole', () => {
  const sb = sequenceSb([cumulative(0.3, { 'claude-haiku-5-5': [0.3, 100] }), crashed, cumulative(0.4, { 'claude-haiku-5-5': [0.4, 50] })]) // 0.4 is above a's 0.3, so the restart guard cannot rescue a wrong lookup
  const s = createSessions({ sb, out: out(), capUsd: 20 })
  s.run('a', 'x'); s.run('b', 'y'); s.run('c', 'z', { cont: true })
  assert.equal(Number(s.sessions[2].costUsd.toFixed(6)), 0.4)
})

test('a result with no modelUsage: its cost is still a running total, but its usage is this call\'s own, so the tokens are not subtracted', () => {
  const plain = (cost, input, output) => JSON.stringify({ type: 'result', is_error: false, total_cost_usd: cost, num_turns: 1, duration_ms: 1, permission_denials: [], usage: { input_tokens: input, output_tokens: output } })
  const sb = sequenceSb([plain(0.2, 100, 10), plain(0.5, 300, 30)])
  const s = createSessions({ sb, out: out(), capUsd: 6 })
  s.run('a', 'x'); s.run('b', 'y', { cont: true })
  assert.deepEqual(s.sessions.map(x => Number(x.costUsd.toFixed(6))), [0.2, 0.3])
  assert.deepEqual([totals(s.sessions).inputTokens, totals(s.sessions).outputTokens], [400, 40])
})

// A person types /rig:plan only when there is no plan yet. /rig:start carries on into the plan in the same turn when it can, and the
// plan skill writes plan.md and the evaluator's plan-review.md; a separate plan session after that does nothing but cost a start-up.
const planSb = (files, weight = 'light') => {
  const prompts = []
  return { prompts, run: (cmd, args) => { prompts.push(args[1]); return { status: 0, stdout: result(0.1), stderr: '' } }, read: rel => files[rel] ?? '', sdlc: () => ({ status: 0, stdout: JSON.stringify({ weight, reasons: [] }) }) }
}
const planned = ['plan.md', 'plan-review.md']

test('plan(): no session when start already wrote plan.md and the evaluator\'s plan-review.md', async () => {
  const sb = planSb(Object.fromEntries(planned.map(f => [`.rig/changes/c/${f}`, 'x'])))
  await liveDriver(sb, { id: 'PX', prompt: '/rig:start x' }, { sessions: createSessions({ sb, out: out(), capUsd: 6 }) }).plan('c')
  assert.deepEqual(sb.prompts, [])
})

// A light plan with no contracts gets no evaluator pass (skills/plan step 5), so it never has a plan-review.md; it is still a finished plan.
test('plan(): no session for a light plan with no contracts and no plan-review.md', async () => {
  const sb = planSb({ '.rig/changes/c/plan.md': '# Plan\n\n## Contracts\nnone\n' })
  await liveDriver(sb, { id: 'PX', prompt: '/rig:start x' }, { sessions: createSessions({ sb, out: out(), capUsd: 6 }) }).plan('c')
  assert.deepEqual(sb.prompts, [])
})

test('plan(): a session when plan.md is missing, or a full or contract plan was written but never reviewed', async () => {
  for (const sb of [planSb({}), planSb({ '.rig/changes/c/plan.md': 'x' }, 'full'), planSb({ '.rig/changes/c/plan.md': '# Plan\n\n## Contracts\n- api/openapi.yaml\n' })]) {
    await liveDriver(sb, { id: 'PX', prompt: '/rig:start x' }, { sessions: createSessions({ sb, out: out(), capUsd: 6 }) }).plan('c')
    assert.equal(sb.prompts.length, 1)
    assert.match(sb.prompts[0], /^\/rig:plan c\./)
  }
})

test('an effort is passed to every session as --effort, and no effort adds no flag', () => {
  const low = fakeSb(result(0.1)), none = fakeSb(result(0.1))
  const a = createSessions({ sb: low, out: out(), capUsd: 6, effort: 'low' })
  a.run('a', 'x'); a.run('b', 'y', { cont: true })
  for (const call of low.calls) assert.equal(call[call.indexOf('--effort') + 1], 'low')
  createSessions({ sb: none, out: out(), capUsd: 6 }).run('a', 'x')
  assert.ok(!none.calls[0].includes('--effort'))
})

test('a deadline shortens each session timeout to the time left, and refuses to start one after it', () => {
  const seen = []
  const sb = { run: (cmd, args, opts) => { seen.push(opts.timeout); return { status: 0, stdout: result(0), stderr: '' } } }
  createSessions({ sb, out: out(), capUsd: 6 }).run('a', 'x')
  assert.equal(seen[0], 18 * 60_000)
  createSessions({ sb, out: out(), capUsd: 6, deadline: Date.now() + 90_000 }).run('b', 'x')
  assert.ok(seen[1] <= 90_000 && seen[1] >= 30_000, String(seen[1]))
  assert.throws(() => createSessions({ sb, out: out(), capUsd: 6, deadline: Date.now() - 1 }).run('c', 'x'), /time budget/)
  assert.equal(seen.length, 2)
})

test('a session that ends on the account usage limit throws usage-limit, after counting its cost, instead of looking like a stuck step', () => {
  const limit = JSON.stringify({ type: 'result', is_error: true, total_cost_usd: 0.4, num_turns: 3, duration_ms: 1, permission_denials: [], result: "You've hit your 5-hour limit · resets 6:50pm (Europe/London)" })
  const sessions = createSessions({ sb: fakeSb(limit), out: out(), capUsd: 6 })
  assert.throws(() => sessions.run('a', 'x'), /usage-limit: You've hit your 5-hour limit/)
  assert.equal(sessions.sessions.length, 1)
  assert.equal(sessions.sessions[0].costUsd, 0.4)
})

test('an ordinary error result is not mistaken for the usage limit', () => {
  const err = JSON.stringify({ type: 'result', is_error: true, total_cost_usd: 0, num_turns: 1, duration_ms: 1, permission_denials: [], result: 'something else went wrong' })
  assert.doesNotThrow(() => createSessions({ sb: fakeSb(err), out: out(), capUsd: 6 }).run('a', 'x'))
})
