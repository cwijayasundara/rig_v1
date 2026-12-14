// The inner loop runs on its own to the one place a person acts, the PR (owner, 2026-11-23): start runs through the plan, plan-check
// stands in for the approval, then build runs through code, verify, PR, one review and the fix of its findings. A repo that sets
// gates.plan true keeps the per-change approval between plan and build (owner, 2026-10-18).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const skill = (s: string): string => fs.readFileSync(path.resolve(import.meta.dirname, '..', 'skills', s, 'SKILL.md'), 'utf8')

test('start continues into plan in the same turn, and plan stops only for the approval', () => {
  assert.match(skill('start'), /call the Skill tool: skill `rig:plan`, args `<slug>`, in this turn/)
  assert.doesNotMatch(skill('start'), /End with `Next: \/rig:plan/)
  assert.match(skill('plan'), /Next: \/rig:approve <slug> \(a person\), then \/rig:build <slug>/)
})

test('by default nothing between a charted intent and its PR waits for a person', () => {
  const s = skill('start'), p = skill('plan'), t = skill('test')
  assert.match(s, /\*\*`asks: none`\*\*[^\n]*overrides step 2 for a charted intent: no `AskUserQuestion` or `superpowers:brainstorming`/)
  assert.match(s, /decide each `settled: no` reason yourself[^\n]*`\(proposed at start\)`; the PR lists them/)
  assert.match(p, /Status `build` \(the default[^\n]*do not stop; run `S plan-check <slug> --commit`[^\n]*call the Skill tool: skill `rig:build`, args `<slug>`, in this turn/)
  assert.match(p, /Status `approve` \(`gates\.plan: true`\): never approve yourself/)
  // verify adds a failing holdout case to its blocks after the waivers, so a requested waiver never unblocks it (independent review a14b676, finding 5)
  assert.doesNotMatch(t, /waive --request holdout/)
  assert.match(t, /A holdout case is never waived[^\n]*S pr <slug> --draft "holdout <failing case ids>[^\n]*stop there[^\n]*never end with options for the person/)
})

test('build continues into test, and test into pr, in the same turn', () => {
  assert.match(skill('build'), /call the Skill tool: skill `rig:test`, args `<slug>`, in this turn/)
  assert.match(skill('test'), /call the Skill tool: skill `rig:pr`, args `<slug>`, in this turn/)
})

// A slash command is something a person types: a skill that chains must say it calls the Skill tool and be allowed to (rig_v1_test 2026-11-24: start stopped with "Next, /rig:plan. I haven't run it").
test('every skill that runs on into the next lists the Skill tool', () => {
  for (const s of ['start', 'plan', 'build', 'test']) assert.match(skill(s).split('\n').find(l => l.startsWith('allowed-tools:')) ?? '', /\bSkill\b/, s)
})

test('pr fixes every review finding without asking, re-verifies with the script and commits review.md once, in the one PR commit', () => {
  const pr = skill('pr')
  assert.doesNotMatch(pr, /only when the person agrees/)
  assert.match(pr, /every item under `## Findings`[^.]*without asking/i)
  assert.match(pr, /go to Deferred/i)
  // /rig:test would hand back to /rig:pr and review again: the fix wave re-verifies with the script.
  assert.match(pr, /run `S verify <slug>`/)
  assert.doesNotMatch(pr, /rerun `\/rig:test <slug>`, then/)
  assert.match(pr, /S pr <slug> --message "<type\(scope\): summary>"` once/)
  assert.doesNotMatch(pr, /fix\(review\)|docs\(review\)/)
  assert.match(pr, /never a second review/i)
  assert.match(pr, /`S activate <slug>` so the hooks guard the fixes/)
  assert.match(pr, /After a stop in step 4 for an unplanned file[^.]*still ship review\.md/)
  assert.match(pr, /same check fails twice, request a waiver with `S waive --request <sensor> <file> <reason>`[^.]*continue to step 5/i)
  assert.match(pr, /plan-gate, harness-tamper, contracts and secrets there is no request: stop and show the check to the person/)
  assert.match(pr, /stop and tell the person[^.]*plan\.md does not list/i)
})

test('start invokes superpowers:brainstorming on the intent and ends with spec.md holding ## Blast radius; plan invokes superpowers:writing-plans into plan.md', () => {
  const s = skill('start'), p = skill('plan')
  assert.match(s, /superpowers:brainstorming/); assert.match(s, /## Blast radius/); assert.match(s, /design doc is frozen/i)
  assert.doesNotMatch(s, /Delegate code searches to one `Explore` agent/, 'the brainstorm does its own recon')
  assert.match(p, /superpowers:writing-plans/); assert.match(p, /interfaces and acceptance tests and no code bodies/)
  // P5 pass 2: prose, the plan-location advice is gone; the execution-method question stays skipped.
  assert.match(p, /skip the skill's execution-method question/)
  assert.match(p, /## Files[^\n]*inside[^\n]*## Blast radius/)
})

test('the chart and start brainstorms are handed the code wiki as cited, warn-only recon', () => {
  for (const name of ['chart', 'start']) { const t = skill(name); assert.match(t, /\.rig\/wiki\/index\.md/, name); assert.match(t, /stale page[^.]*hint[^.]*never as fact/, name) }
})

test('nothing after approve asks the person a question except the existing stop cases', () => {
  // start asks its foreseen questions in one AskUserQuestion batch before the spec (sprint 1 run findings, F7); the rest never ask.
  for (const name of ['build', 'test', 'pr', 'plan']) assert.doesNotMatch(skill(name), /AskUserQuestion/, `${name} must not ask`)
})
