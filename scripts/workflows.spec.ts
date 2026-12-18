// Least privilege for the CI workflows rig ships and runs (harness readiness 0.4). A workflow that reads text an outsider can write
// (PR titles, issue bodies, comments, branch names) must not hold a write token or a secret that text could reach.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { parse } from 'yaml'
import { workflowFindings, hasSecret, type Workflow } from './testkit.ts'

const ROOT = path.join(import.meta.dirname, '..')
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('the CI template and this repo\'s own workflows hold no write token and no reachable secret', () => {
  assert.deepEqual(workflowFindings(read('templates/rig-check.yml'), true), [])
  for (const f of fs.readdirSync(path.join(ROOT, '.github/workflows'))) assert.deepEqual(workflowFindings(read(`.github/workflows/${f}`)), [], f)
})

test('the only secret in the CI template is read by the consumer checkout step, from the base config', () => {
  const w = parse(read('templates/rig-check.yml')) as Workflow
  const users = (w.jobs?.['rig-check']?.steps ?? []).filter(s => hasSecret(s.env))
  assert.deepEqual(users.map(s => s.name), ['Check out consumer repos'])
  assert.match(users[0]?.run ?? '', /\$RUNNER_TEMP\/sensors\.json/)
})

test('workflowFindings rejects each way a workflow can hand outsiders a privileged token', () => {
  const wf = (over: string, step = '      - run: echo ok'): string => `name: x\non: pull_request\npermissions:\n  contents: read\n${over}\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n${step}\n`
  const cases: [string, string, RegExp][] = [
    ['pull_request_target', 'name: x\non: pull_request_target\npermissions:\n  contents: read\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n', /pull_request_target/],
    ['issue_comment', 'name: x\non:\n  issue_comment:\n    types: [created]\npermissions:\n  contents: read\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n', /issue_comment/],
    ['no permissions', 'name: x\non: pull_request\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n', /no top-level permissions/],
    ['write token', 'name: x\non: pull_request\npermissions:\n  contents: write\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n', /grant write/],
    ['job write', wf('').replace('    runs-on', '    permissions:\n      pull-requests: write\n    runs-on'), /job j grants write/],
    ['PR title in run', wf('', '      - run: echo "${{ github.event.pull_request.title }}"'), /interpolated/],
    ['head_ref in run', wf('', '      - run: git checkout ${{ github.head_ref }}'), /interpolated/],
    ['github-script injection', wf('', '      - uses: actions/github-script@v7\n        with:\n          script: console.log("${{ github.event.pull_request.title }}")'), /interpolated/],
    ['ref_name in run', wf('', '      - run: git checkout ${{ github.ref_name }}'), /interpolated/],
    ['bracket form', wf('', "      - run: echo ${{ github['event']['issue']['title'] }}"), /interpolated/],
    ['toJSON(github)', wf('', '      - run: echo ${{ toJSON(github) }}'), /interpolated/],
    ['secrets: inherit', 'name: x\non: pull_request\npermissions:\n  contents: read\njobs:\n  j:\n    uses: ./.github/workflows/d.yml\n    secrets: inherit\n', /passes secrets/],
    ['workflow_dispatch with inputs', 'name: x\non:\n  workflow_dispatch:\n    inputs:\n      msg:\n        type: string\npermissions:\n  contents: read\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n', /workflow_dispatch declares inputs/],
    ['secret in run', wf('', '      - run: curl -H "${{ secrets.TOKEN }}" x'), /secret is interpolated/],
    ['workflow env secret', wf('env:\n  T: ${{ secrets.TOKEN }}'), /workflow env/],
    ['job env secret', wf('').replace('    runs-on', '    env:\n      T: ${{ secrets.TOKEN }}\n    runs-on'), /job env/],
  ]
  for (const [name, text, re] of cases) assert.match(workflowFindings(text).join('\n'), re, name)
  assert.deepEqual(workflowFindings(wf('', '      - run: echo ${{ github.event.pull_request.number }} ${{ github.event.pull_request.head.sha }}')), [], 'numbers and SHAs are safe')
  assert.match(workflowFindings('').join(), /not a workflow/)
  assert.deepEqual(workflowFindings('name: x\non: workflow_dispatch\npermissions:\n  contents: read\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n'), [], 'a bare manual trigger carries no text')
  assert.match(workflowFindings(wf('', '      - uses: actions/checkout@v4'), true).join('\n'), /keeps the token/)
  assert.deepEqual(workflowFindings(wf('', '      - uses: actions/checkout@v4\n        with:\n          persist-credentials: false'), true), [])
})

test('/rig:pr may read a PR and comment on it, and no more: no merge, api or push through gh', () => {
  const tools = /^allowed-tools: (.*)$/m.exec(read('skills/pr/SKILL.md'))?.[1] ?? ''
  const bash = tools.match(/Bash\([^)]*\)/g) ?? []
  const net = bash.filter(b => /\b(gh|curl|wget|ssh|git (push|commit|reset|checkout))\b|Bash\(\*/.test(b))
  assert.deepEqual(net, ['Bash(gh pr view*)', 'Bash(gh pr comment*)'])
})

test('ai-review runs on every same-repo PR, and only the lead override needs the label', () => {
  const w = parse(read('templates/rig-check.yml')) as Workflow
  const jobs = w.jobs as Record<string, { if?: string; needs?: unknown }>
  const ai = jobs['ai-review']!, lo = jobs['lead-override']!
  assert.doesNotMatch(ai.if ?? '', /rig-lead-override/)
  assert.match(ai.if ?? '', /head\.repo\.full_name == github\.repository/, 'fork PRs have no secrets: skip, never fail')
  assert.match(lo.if ?? '', /rig-lead-override/)
  assert.equal(lo.needs, 'ai-review')
})

test('ai-review runs a security pass from the base branch and gates both reviews with the base branch\'s review-gate', () => {
  const t = read('templates/rig-check.yml')
  assert.match(t, /git show "origin\/\$BASE:\.rig\/security-brief\.md"/)
  const steps = (parse(t) as Workflow).jobs!['ai-review']!.steps as { id?: string; name?: string; run?: string; env?: Record<string, string> }[]
  const load = steps.findIndex(s => s.name === 'Load the review gate from the base branch'), gate = steps.find(s => s.name === 'Gate on both reviews')!
  assert.ok(load >= 0 && load < steps.findIndex(s => s.id === 'prev'), 'loaded before the saved review is judged')
  assert.match(steps[load]!.run ?? '', /git cat-file -e "origin\/\$BASE:\.rig\/bin\/reviewgate\.ts"[\s\S]*git show "origin\/\$BASE:\$f"/, 'the gate comes from the base')
  assert.ok(!hasSecret(steps[load]!.env) && !hasSecret(gate.env), 'no secret reaches the gate')
  for (const [f, label] of [['review.md', 'AI review'], ['security.md', 'security review']]) assert.match(gate.run ?? '', new RegExp(`G "\\$RUNNER_TEMP/${f}" "${label}"`), f)
  assert.match(gate.run ?? '', /G\(\) \{ node --disable-warning=ExperimentalWarning "\$RUNNER_TEMP\/sdlc\/sdlc\.ts" review-gate "\$1" --label "\$2" \$\{\{ vars\.RIG_AI_REVIEW == 'observe' && '--observe' \|\| '' \}\}; \}/)
  assert.doesNotMatch(t, /awk '/, 'no Markdown grep decides the gate')
})

test('both CI reviewers are told what Pre-existing is and that it never changes the verdict, and the gate fails closed', () => {
  const t = read('templates/rig-check.yml')
  assert.equal((t.match(/a line the diff did not add or change goes under ## Pre-existing/g) ?? []).length, 2)
  assert.equal((t.match(/Pre-existing items never change the verdict/g) ?? []).length, 2)
  assert.doesNotMatch(t, /\.rig\/review-brief\.md/, 'nothing installs that path; vendored templates live under .rig/templates/')
  assert.match(t, /set -o pipefail/)
  assert.doesNotMatch(t, /"verdict: pass" \]/, 'the verdict word alone never fails the gate: only a critical or high finding does')
})

test('rig-check runs in the merge queue: merge_group triggers it, ai-review stays a PR job, and the base comes from the queue', () => {
  const w = parse(read('templates/rig-check.yml')) as Workflow
  assert.ok(Object.keys(w.on as object).includes('merge_group'))
  assert.match((w.jobs as Record<string, { if?: string }>)['ai-review']!.if ?? '', /github\.event_name == 'pull_request'/)
  const t = read('templates/rig-check.yml')
  assert.equal((t.match(/BASE: \$\{\{ github\.base_ref \|\| github\.event\.merge_group\.base_ref \}\}/g) ?? []).length, 4, 'the check, the base checker, the holdout step and the lessons step (skipped while rig is off)')
  assert.equal((t.match(/origin\/\$\{BASE#refs\/heads\/\}/g) ?? []).length, 5)
})

test('CI reviews the delta only, with a turn cap, no lockfiles or vendored harness, and a newer push cancels the older run', () => {
  const t = read('templates/rig-check.yml')
  const w = parse(t) as Workflow & { concurrency?: { group?: string; 'cancel-in-progress'?: boolean } }
  assert.match(w.concurrency?.group ?? '', /pull_request\.number/)
  assert.equal(w.concurrency?.['cancel-in-progress'], true)
  assert.equal((t.match(/claude -p --model opus --effort high --max-turns 25 /g) ?? []).length, 2, 'both CI reviews set their effort (R7)')
  assert.equal((t.match(/Review only what this diff adds or changes; read another file only to understand a changed line, and never review code the diff does not change\./g) ?? []).length, 2)
  assert.match(t, /git diff "\$range" -- \. ':\(exclude\)\*package-lock\.json'[^\n]*':\(exclude\)\.rig\/bin'/)
  assert.match(t, /if \[ -n "\$SINCE" \]; then range="\$SINCE\.\.HEAD"; else range="origin\/\$BASE\.\.\.HEAD"; fi/, 'a full review diffs from the base')
})

test('the holdout step runs every base case with --base and notes that project setup must precede it', () => {
  const t = read('templates/rig-check.yml')
  assert.match(t, /holdout --ci --base "origin\/\$\{BASE#refs\/heads\/\}"/)
  assert.match(t, /project's setup steps must precede/)
})

test('CI runs the dashboard mod tests: hooks/dashboard.test.ts has a test:mod script and a ci.yml step that calls it', () => {
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }
  assert.equal(pkg.scripts['test:mod'], 'claude plugin test .')
  assert.match(read('.github/workflows/ci.yml'), /run: npm run test:mod/)
})

// Every new head is reviewed: only a label change reuses a review, one that passed on the same head for the same PR; anything else reviews again.
test('ai-review reviews every push: only a label change reuses a pass on the same head and PR, and the reuse fails open to a review', { skip: process.platform === 'win32' }, () => {
  const w = parse(read('templates/rig-check.yml')) as Workflow
  const steps = (w.jobs as Record<string, { steps: { id?: string; name?: string; if?: string; run?: string }[] }>)['ai-review']!.steps
  const once = steps.find(s => s.id === 'once')!
  for (const n of ['Review the diff with a clean context', 'Review the diff for security']) assert.match(steps.find(s => s.name === n)!.if ?? '', /steps\.once\.outputs\.skip != 'true'/, n)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'once-'))
  fs.writeFileSync(path.join(dir, 'gh'), '#!/bin/sh\necho "$@" >> "$GH_LOG"\n[ "$GH_FAIL" = 1 ] && exit 1\necho "$GH_COUNT"\n', { mode: 0o755 })
  const run = (env: Record<string, string>): { skip: string; asked: string } => {
    const out = path.join(dir, 'out'), log = path.join(dir, 'log'); fs.rmSync(out, { force: true }); fs.rmSync(log, { force: true })
    spawnSync('bash', ['-c', once.run!], { env: { PATH: dir + ':' + process.env.PATH, GITHUB_OUTPUT: out, GH_LOG: log, REPO: 'o/r', PR: '7', HEAD: 'headsha', ...env } })
    return { skip: fs.readFileSync(out, 'utf8').trim(), asked: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' }
  }
  assert.equal(run({ ACTION: 'opened', GH_COUNT: '1' }).skip, 'skip=false', 'opened always reviews')
  assert.equal(run({ ACTION: 'reopened', GH_COUNT: '1' }).skip, 'skip=false')
  const push = run({ ACTION: 'synchronize', GH_COUNT: '1' })
  assert.equal(push.skip, 'skip=false', 'a push always reviews, even after an earlier pass'); assert.equal(push.asked, '', 'a push asks nothing')
  const label = run({ ACTION: 'labeled', GH_COUNT: '1' })
  assert.equal(label.skip, 'skip=true'); assert.match(label.asked, /commits\/headsha\/check-runs/, 'a label change asks about the head')
  assert.match(label.asked, /any\(\.pull_requests\[\]\?; \.number == 7\)/, 'only a run for this PR counts')
  assert.equal(run({ ACTION: 'unlabeled', GH_COUNT: '0' }).skip, 'skip=false', 'no passing review on the head: review')
  assert.equal(run({ ACTION: 'labeled', GH_FAIL: '1' }).skip, 'skip=false', 'an unreadable answer reviews')
  assert.equal(run({ ACTION: 'labeled', GH_COUNT: '1', PR: '' }).skip, 'skip=false', 'no PR number: review')
  assert.match(steps.find(s => s.name === 'Gate on both reviews')!.run ?? '', /SKIP" = true \]; then[^\n]*exit 0/)
})

// A push after a review reviews only the commits since the newest reviewed one, given that review's findings (the Claude apps team's
// "later rounds review only new changes and do not reopen closed findings"); anything it cannot prove safe is a full review.
test('ai-review on a push reviews only the commits since the last saved review, and falls back to a full review', { skip: process.platform === 'win32' }, () => {
  const t = read('templates/rig-check.yml')
  const w = parse(t) as Workflow
  const job = (w.jobs as Record<string, { if?: string; steps: { id?: string; name?: string; if?: string; uses?: string; run?: string; env?: Record<string, string>; with?: Record<string, string> }[] }>)['ai-review']!
  assert.match(job.if ?? '', /!github\.event\.pull_request\.draft/, 'a draft is not reviewed')
  assert.match(JSON.stringify(w.on), /ready_for_review/, 'marking it ready reviews it')
  const steps = job.steps, prev = steps.find(s => s.id === 'prev')!
  // The default pull_request checkout is the synthetic merge, whose first parent is the base: the walk back never met a reviewed PR commit (independent review a14b676, finding 1).
  assert.equal(steps.find(s => (s.uses ?? '').startsWith('actions/checkout@'))!.with?.ref, '${{ github.event.pull_request.head.sha }}', 'ai-review reads the PR head')
  assert.match(prev.if ?? '', /steps\.once\.outputs\.skip != 'true'/)
  for (const n of ['Review the diff with a clean context', 'Review the diff for security']) assert.equal(steps.find(s => s.name === n)!.env?.SINCE, '${{ steps.prev.outputs.since }}', n)
  const save = steps.find(s => s.name === 'Save this review for the next push')!
  assert.match(save.uses ?? '', /^actions\/upload-artifact@/); assert.equal(save.with?.name, 'ai-review-${{ github.event.pull_request.head.sha }}')
  assert.ok(steps.indexOf(save) < steps.findIndex(s => s.name === 'Gate on both reviews'), 'saved before the gate can fail the job')
  for (const f of ['review.md', 'security.md']) assert.match(t, new RegExp(`prior="This PR was reviewed at \\$SINCE: that review is \\$RUNNER_TEMP/prev/${f}`), f)
  assert.equal((t.match(/repeat it under ## Findings when it still stands, drop it when fixed\. Raise nothing new on a line this diff does not change/g) ?? []).length, 2)
  assert.equal((t.match(/The same problem in several places is one finding: give its first path:line and name the other places in it\. \$prior" \| tee/g) ?? []).length, 2)

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prev-')), repo = path.join(dir, 'repo'), bin = path.join(dir, 'bin'), tmp = path.join(dir, 'tmp')
  fs.mkdirSync(repo); fs.mkdirSync(bin); fs.mkdirSync(tmp); fs.symlinkSync(path.join(ROOT, 'scripts'), path.join(tmp, 'sdlc')) // the gate the load step copies from the base
  const git = (...a: string[]): string => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir } }).stdout.trim()
  const commit = (f: string): string => { fs.writeFileSync(path.join(repo, f), f); git('add', f); git('commit', '-qm', f); return git('rev-parse', 'HEAD') }
  git('init', '-q', '-b', 'main'); commit('base'); git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('checkout', '-q', '-b', 'pr'); const a = commit('a'); commit('b')
  const zipOf = (review: string, security: string): string => {
    const z = fs.mkdtempSync(path.join(dir, 'z-')); fs.writeFileSync(path.join(z, 'review.md'), review); fs.writeFileSync(path.join(z, 'security.md'), security)
    spawnSync('zip', ['-q', 'a.zip', 'review.md', 'security.md'], { cwd: z }); return path.join(z, 'a.zip')
  }
  // the fake gh answers an artifact id only for GH_SHA, and serves GH_ZIP as its archive
  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\necho "$@" >> "$GH_LOG"\n[ "$GH_FAIL" = 1 ] && exit 1\ncase "$2" in *"/zip") cat "$GH_ZIP" ;; *"ai-review-$GH_SHA&"*) echo 42 ;; esac\n', { mode: 0o755 })
  const run = (env: Record<string, string>): { since: string; asked: string } => {
    const out = path.join(dir, 'out'), log = path.join(dir, 'log'); fs.rmSync(out, { force: true }); fs.rmSync(log, { force: true })
    spawnSync('bash', ['-e', '-c', prev.run!], { cwd: repo, env: { PATH: bin + ':' + process.env.PATH, HOME: dir, GITHUB_OUTPUT: out, GH_LOG: log, RUNNER_TEMP: tmp, REPO: 'o/r', BASE: 'main', GH_SHA: a, ...env } })
    return { since: /since=(.*)/.exec(fs.readFileSync(out, 'utf8'))?.[1] ?? 'missing', asked: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' }
  }
  const good = zipOf('verdict: changes-needed\n## Findings\n- [severity: high] a:1: x → y\n', 'verdict: pass\n')
  assert.equal(run({ ACTION: 'synchronize', GH_ZIP: zipOf('verdict: changes-needed\n## Issues\n- [severity: high] a:1: x → y\n', 'verdict: pass\n') }).since, '', 'a malformed saved review is not reused')
  const opened = run({ ACTION: 'opened', GH_ZIP: good })
  assert.equal(opened.since, '', 'opened is a full review'); assert.equal(opened.asked, '', 'and asks nothing')
  assert.equal(run({ ACTION: 'ready_for_review', GH_ZIP: good }).since, '', 'ready for review is a full review')
  assert.equal(run({ ACTION: 'synchronize', GH_ZIP: good }).since, a, 'a push reviews from the last reviewed commit, even after a failed review')
  assert.match(fs.readFileSync(path.join(tmp, 'prev', 'review.md'), 'utf8'), /severity: high/, 'its findings are there for the reviewer')
  assert.equal(run({ ACTION: 'synchronize', GH_ZIP: good, GH_SHA: 'nothing' }).since, '', 'no saved review: full review')
  assert.equal(run({ ACTION: 'synchronize', GH_ZIP: good, GH_FAIL: '1' }).since, '', 'an unreadable answer: full review')
  assert.equal(run({ ACTION: 'synchronize', GH_ZIP: zipOf('verdict: pass (rig is off: x)\n', 'verdict: pass\n') }).since, '', 'an off-switch pass reviewed nothing')
  assert.equal(run({ ACTION: 'synchronize', GH_ZIP: zipOf('no verdict\n', 'verdict: pass\n') }).since, '', 'a review without a verdict does not count')
  git('checkout', '-q', '--detach', 'origin/main'); git('merge', '-q', '--no-ff', '--no-edit', 'pr')
  assert.equal(run({ ACTION: 'synchronize', GH_ZIP: good }).since, '', 'on the merge ref the walk finds nothing: hence the head checkout'); git('checkout', '-q', 'pr')
  git('checkout', '-q', 'main'); commit('main2'); git('update-ref', 'refs/remotes/origin/main', 'HEAD'); git('checkout', '-q', 'pr'); git('merge', '-q', '--no-edit', 'main'); commit('c')
  assert.equal(run({ ACTION: 'synchronize', GH_ZIP: good }).since, '', 'a merge from the base since the review: full review')
})
