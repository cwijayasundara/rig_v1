// A plan is told which earlier requirements sit behind the files it will touch (design 2026-12-17): chart trace read backwards, from git.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo, sdlc, write, gitIn } from './testkit.ts'

const sprint = (n: number): string => `.rig/product/sprints/sprint-${n}`
const commit = (repo: string, m: string): void => { gitIn(repo, 'add', '-A'); gitIn(repo, 'commit', '-qm', m, '--no-verify') }
function merged(repo: string, n: number, slug: string, files: Record<string, string>): void {
  write(repo, `${sprint(n)}/requirements.md`, '- AC-1.1 [rule] prd.md:10 "A note holds at most 80 characters"\n- DR-1 [rule] prd.md:14 "Ids are never reused."\n')
  write(repo, `${sprint(n)}/intents/${slug}.md`, `---\nsprint: ${n}\nprd: [FR-1]\n---\n# i\n\n## Behaviours\n- B1 (FR-1, AC-1.1): refuses a long note\n- B2 (FR-1, DR-1): never reuses an id\n\n## Open questions\nnone\n`)
  for (const [f, t] of Object.entries(files)) write(repo, f, t)
  write(repo, `.rig/changes/${slug}/pr.md`, `---\nstate: open\n---\n${slug}\n`); commit(repo, `feat: ${slug}`)
}
const NOTES = { 'src/notes.ts': 'export const max = 80\n', 'tests/notes.test.ts': "test('AC-1.1 refuses 81 characters', () => {})\n" }
function plan(repo: string, files: string[]): void {
  sdlc(repo, ['new', 'demo'])
  write(repo, '.rig/changes/demo/spec.md', `# Spec\n\n## Behaviours\n- B1: x\n\n## Blast radius\n${files.join('\n')}\n\n## Open questions\nnone\n`)
  write(repo, '.rig/changes/demo/plan.md', `# Plan\n\n## Files\n${files.map(f => `- ${f}`).join('\n')}\n\n## Tests\n- B1: tests/demo.test.ts, unit.\n\n## Open questions\nnone\n`)
}
const start = (): string => { const repo = makeRepo(); sdlc(repo, ['init']); return repo }

test('approve --check names the earlier requirements and tests behind each existing file of the plan, and dependents prints them too', () => {
  const repo = start(); merged(repo, 1, 'notes', NOTES)
  plan(repo, ['src/notes.ts', 'src/new.ts'])
  for (const args of [['approve', 'demo', '--check'], ['dependents', 'demo']]) {
    const r = sdlc(repo, args), text = r.stdout + r.stderr
    assert.match(text, /earlier requirements: 1 of the 1 existing file\(s\) this change touches/, args[0])
    assert.match(text, /^- src\/notes\.ts: sprint 1 notes \(AC-1\.1, DR-1\); tests: tests\/notes\.test\.ts$/m)
  }
})

test('a change is never listed as its own earlier work, and new files or a repo with no merged chart print nothing', () => {
  const repo = start(); merged(repo, 1, 'notes', NOTES)
  write(repo, '.rig/changes/notes/plan.md', '# Plan\n\n## Files\n- src/notes.ts\n')
  assert.doesNotMatch(sdlc(repo, ['dependents', 'notes']).stdout, /earlier requirements/)
  plan(repo, ['src/new.ts'])
  assert.doesNotMatch(sdlc(repo, ['dependents', 'demo']).stdout, /earlier requirements/)
  const bare = start(); write(bare, 'src/a.ts', 'export {}\n'); commit(bare, 'base'); plan(bare, ['src/a.ts'])
  assert.doesNotMatch(sdlc(bare, ['dependents', 'demo']).stdout, /earlier/)
})

test('a directory in the plan is expanded, and a file that moved since is counted, never silently dropped', () => {
  const repo = start(); merged(repo, 1, 'notes', { ...NOTES, 'src/old.ts': 'export {}\n' })
  gitIn(repo, 'mv', 'src/old.ts', 'src/moved.ts'); commit(repo, 'refactor: move')
  plan(repo, ['src/'])
  const text = sdlc(repo, ['dependents', 'demo']).stdout
  assert.match(text, /^- src\/notes\.ts: sprint 1 notes/m)
  assert.match(text, /1 file\(s\) an earlier change touched have since moved or gone/)
})

test('twenty rows are printed and the rest counted; --json holds every row with the wording', () => {
  const repo = start()
  merged(repo, 1, 'notes', Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`src/f${String(i).padStart(2, '0')}.ts`, 'export {}\n'])))
  plan(repo, ['src/'])
  const text = sdlc(repo, ['dependents', 'demo']).stdout
  assert.equal(text.match(/^- src\/f\d+\.ts: sprint 1/gm)?.length, 20)
  assert.match(text, /1 more row\(s\): dependents demo --json/)
  assert.match(text, /tests: none names them/)
  const j = JSON.parse(sdlc(repo, ['dependents', 'demo', '--json']).stdout) as { touched: number; gone: number; rows: { rules: { id: string; quote: string }[] }[] }
  assert.deepEqual([j.touched, j.gone, j.rows.length], [21, 0, 21])
  assert.deepEqual(j.rows[0]?.rules[1], { id: 'DR-1', quote: 'Ids are never reused.' })
})
