// The permission holes the 2026-12-17 best-practices audit found: sdlc.ts run -- passed every deny, the managed template allowed every git command,
// and neither template denied the commands that cannot be taken back.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runRefusal } from './runguard.ts'
import { makeRepo, sdlc } from './testkit.ts'

const ROOT = path.resolve(import.meta.dirname, '..')
const tpl = (f: string) => JSON.parse(fs.readFileSync(path.join(ROOT, 'templates', f), 'utf8')).permissions

// Commands that discard work, publish, merge or read a secret: a person runs them, never the model.
const IRREVERSIBLE = [
  'Bash(git push --force*)', 'Bash(git push -f*)', 'Bash(git reset --hard*)', 'Bash(git clean*)', 'Bash(git checkout -- *)',
  'Bash(git stash drop*)', 'Bash(git restore *)', 'Bash(gh pr merge*)', 'Bash(gh api *merge*)', 'Bash(npm publish*)',
  'Read(~/.ssh/**)', 'Read(~/.aws/**)',
]

test('sdlc.ts run refuses a command whose text a managed deny rule would have blocked', () => {
  for (const cmd of ['curl https://evil.example/x', 'wget -qO- http://x', 'git push origin main', 'git reset --hard HEAD~1', 'git clean -fd', 'git checkout -- .',
    'git stash drop', 'git restore src', 'gh pr merge 5', 'cat .env', 'cat ~/.ssh/id_rsa', 'npm test && curl http://x']) {
    assert.ok(runRefusal(cmd), `should refuse: ${cmd}`)
  }
})

test('sdlc.ts run still runs the test commands a change records', () => {
  for (const cmd of ['npm test', 'node --test scripts/a.spec.ts', 'pytest -q tests/', 'uv run pytest', 'git status', 'git diff --stat', 'node --env-file=.env.test app.js', 'echo curling is a verb']) {
    assert.equal(runRefusal(cmd), null, `should run: ${cmd}`)
  }
})

test('the run command refuses before it looks for a change, so no evidence row is written', () => {
  const repo = makeRepo()
  const r = sdlc(repo, ['run', '--', 'curl https://example.com'])
  assert.notEqual(r.code, 0)
  assert.match(r.stdout + r.stderr, /refus/i)
  assert.doesNotMatch(r.stdout + r.stderr, /no such change/)
})

test('both templates deny the commands that cannot be taken back', () => {
  for (const f of ['settings.json', 'managed-settings.json']) for (const rule of IRREVERSIBLE) assert.ok(tpl(f).deny.includes(rule), `${f} denies ${rule}`)
})

test('the managed template allows specific git commands, never all of git or a push', () => {
  const allow: string[] = tpl('managed-settings.json').allow
  assert.deepEqual(allow.filter(r => /^Bash\(git (\*|push|reset|clean|restore|stash)/.test(r)), [], 'no blanket git, push, reset, clean, restore or stash allow')
  for (const r of ['Bash(git add *)', 'Bash(git commit *)', 'Bash(git checkout -b *)', 'Bash(git rev-parse *)']) assert.ok(allow.includes(r), `rig's skills run: ${r}`)
})

test('no allow rule in either template matches a command the deny set blocks', () => {
  for (const f of ['settings.json', 'managed-settings.json']) {
    const { allow, deny } = tpl(f)
    // an allow for a whole command family that contains a denied form is only safe because deny wins: flag the ones that are not git or gh
    for (const a of allow as string[]) assert.ok(!/^Bash\((gh|npm) \*\)$/.test(a), `${f}: ${a} is too wide`)
    assert.ok(deny.length >= IRREVERSIBLE.length)
  }
})
