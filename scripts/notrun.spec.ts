// A sensor that checked nothing (its pack printed a NOT_RUN_HERE text and exited 0) is not a pass (independent review a14b676,
// finding 8): the gate shows it as a warning, never ratchets on it and never clears a known-red entry with it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, sdlc, hook, write, registry, gitIn } from './testkit.ts'

const say = (line: string, code = 0): string => `node -e "console.log(process.argv[1]); process.exit(${code})" '${line}'`
const SKIP = 'layers: not enforced here (no approved layers config)'

function turn(sensors: object[], knownRed: string[] = []) {
  const repo = makeRepo(); sdlc(repo, ['init'])
  write(repo, '.rig/sensors.json', registry({ knownRed, extra: { sensors } }))
  write(repo, 'src/app.js', 'export const a = 1\n'); gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', 'base')
  hook(repo, 'prompt-submit', {}); write(repo, 'src/app.js', 'export const a = 2\n')
  return { repo, r: sdlc(repo, ['check', '--at', 'stop']) }
}
const s = (id: string, cmd: string, more: object = {}) => ({ id, cmd, cadence: 'turn', blocks: true, guide: 'Check it.', ...more })

test('a sensor that says it checked nothing here warns instead of passing', () => {
  const { r } = turn([s('layers', say(SKIP))])
  assert.equal(r.code, 0, r.stdout)
  assert.match(r.stdout, /warn: \d+ \(.*\blayers 1/)
})

test('a ratchet that checked nothing neither blocks for a missing number nor moves its baseline', () => {
  const { repo, r } = turn([s('duplication', say('duplication: not enforced here (jscpd wrote no report)'), { ratchet: 'down' })])
  assert.equal(r.code, 0, r.stdout)
  assert.doesNotMatch(r.stdout, /printed no number/)
  assert.ok(!fs.existsSync(path.join(repo, '.rig/ratchets.json')) || !/duplication/.test(fs.readFileSync(path.join(repo, '.rig/ratchets.json'), 'utf8')), 'no baseline from no evidence')
})

test('a known-red sensor that checked nothing stays known red', () => {
  const { repo } = turn([s('lint', say('lint: does not run here (no linter)'))], ['lint'])
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(repo, '.rig/sensors.json'), 'utf8')).knownRed, ['lint'])
})
