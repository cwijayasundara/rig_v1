// The init skill tells a model how to write .rig/sensors.json; what it shows must be what the harness's own parser accepts.
// A live run wrote `fast`/`full` as strings (as the skill said), and the ship gate then refused every change.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const skill = fs.readFileSync(path.resolve(import.meta.dirname, '../skills/init/SKILL.md'), 'utf8')

test('init skill: never says fast/full are plain command strings', () => {
  assert.doesNotMatch(skill, /`fast`\/`full` command strings/)
})

test('init skill: a Node scaffold uses `node --test` with no directory argument (Node 24 treats `test/` as a module path)', () => {
  assert.match(skill, /`node --test`[^.]*no directory argument/)
  assert.doesNotMatch(skill, /node --test test\//)
})

test('init skill: no marketplace registration or mod is left (step 4a deleted the mod)', () => {
  assert.doesNotMatch(skill, /marketplace add|\.rig\/mod|rig-review|\.claude-plugin\//)
})

test('init skill: writes rig docs into README.md between markers, brownfield in place and greenfield new', () => {
  const tpl = fs.readFileSync(path.resolve(import.meta.dirname, '../templates/readme-rig.md'), 'utf8')
  assert.match(skill, /templates\/readme-rig\.md/)
  assert.match(skill, /\*\*Brownfield:\*\* keep the existing `README\.md`/)
  assert.match(skill, /\*\*Greenfield:\*\* create `README\.md`/)
  assert.match(tpl, /^<!-- rig:begin/)
  assert.match(tpl.trimEnd(), /<!-- rig:end -->$/)
  assert.match(tpl, /### Architecture/)
  assert.match(tpl, /### User guide/)
  assert.match(tpl, /### Layout/)
  for (const dir of ['.claude/commands/rig/', '.claude/agents/', '.rig/bin/', '.rig/mod/', '.rig/githooks/', '.rig/guides/', '.rig/templates/', '.rig/product/', '.rig/changes/']) assert.ok(tpl.includes(`| \`${dir}`), `layout map lists ${dir}`)
  assert.doesNotMatch(tpl, /\{\{P\}\}|\/rig-(start|next|approve|waive|status)\b/, 'skills are /rig:x in every install mode')
  assert.doesNotMatch(tpl, /\{\{BRAIN\}\}/)
})

test('init skill: pins Sonnet in its frontmatter, so an Opus session does not run init', () => {
  assert.match(skill, /^---\n[\s\S]*?\nmodel: sonnet\n[\s\S]*?\n---/)
  assert.doesNotMatch(skill, /Model check/)
})

test('init skill: the baseline runs through `sdlc.ts baseline`, never `run` or `quality` (both need a change, and init has none)', () => {
  assert.match(skill, /sdlc\.ts baseline/)
  assert.doesNotMatch(skill, /through `sdlc\.ts run`|sdlc\.ts quality <first-change-slug>/)
})

test('init skill: never tells the model to write `/rig-start`, and runs no preflight', () => {
  assert.doesNotMatch(skill, /names its skills `rig-\*`|`\/rig-` for a standalone/)
  assert.doesNotMatch(skill, /preflight|valueRate/)
})

test('init skill: allowed-tools grants the scaffold commands init itself instructs (git, npm, node, make), and no blanket ones', () => {
  const tools = /^allowed-tools: (.*)$/m.exec(skill)?.[1] ?? ''
  for (const t of ['Bash(git init*)', 'Bash(git add *)', 'Bash(git commit *)', 'Bash(git remote*)', 'Bash(npm test*)', 'Bash(node --test*)', 'Bash(node --check *)', 'Bash(make test*)']) assert.ok(tools.includes(t), `allowed-tools is missing ${t}: ${tools}`)
  for (const t of ['Bash(git *)', 'Bash(npm *)', 'Bash(node *)', 'Bash(make *)']) assert.ok(!tools.includes(t), `allowed-tools grants ${t}, which runs any code unprompted: ${tools}`)
})

// P4 (2026-12-12): the permission layer, not prose, bounds the shell; only the write rule stays, with its reason.
test('init skill: writes go through Write with the reason, and no one-command-per-call rule', () => {
  assert.match(skill, /Write files with Write \(never a redirect, `printf` or heredoc\): the per-edit checks see only Write and Edit/)
  assert.doesNotMatch(skill, /own Bash call|compound commands are denied/)
})

test('init skill: the greenfield lint script never writes helper files under .rig/', () => {
  assert.match(skill, /never write scaffold helper files under `\.rig\/`/)
})

test('init skill: --quick is the no-question fast lane that turns on workflows', () => {
  assert.match(skill, /argument-hint: '\[--quick \| --defaults\]/)
  const mode = /## `--quick` mode\n([\s\S]*?)\n## /.exec(skill)?.[1] ?? ''
  assert.match(mode, /no AskUserQuestion at all/)
  assert.match(mode, /`--workflows`[^\n]*only when `git remote get-url origin` succeeds/)
  assert.doesNotMatch(mode, /claude plugin install|~\/\.claude\/settings/)
})

test('init skill: greenfield and PRD repos are sent to /rig:chart 0 first, a one-off change to /rig:start', () => {
  const tpl = fs.readFileSync(path.resolve(import.meta.dirname, '../templates/readme-rig.md'), 'utf8')
  assert.match(skill, /Greenfield, or any repo with a PRD[^\n]*`Next: \/rig:chart 0 @docs\/prd\/sprint-0\/prd\.md`/)
  assert.match(skill, /docs\/prd\/sprint-0\/prd\.md/)
  assert.match(skill, /One-off change with no PRD[^\n]*\/rig:start/)
  assert.match(tpl, /\/rig:chart 0/)
  assert.match(tpl, /docs\/prd\/sprint-0\/prd\.md/)
})

test('init skill: a greenfield CLAUDE.md maps only files that exist on disk, PRD design is marked planned', () => {
  assert.match(skill, /only files that exist on disk/)
  assert.match(skill, /Planned \(from the PRD\)/)
})

test('init skill: --quick and --defaults end by telling the person the commit command, since they ask no question', () => {
  assert.match(skill, /Under `--defaults` and `--quick` do not commit[^\n]*`git add /)
})

test('init skill: only brownfield runs wiki init; greenfield and Both never do (2026-10-25 shop_app greenfield got a wiki.json)', () => {
  const brownfield = skill.slice(skill.indexOf('## Brownfield'), skill.indexOf('## Greenfield'))
  const rest = skill.slice(skill.indexOf('## Greenfield'))
  assert.match(brownfield, /sdlc\.ts wiki init/)
  assert.doesNotMatch(rest, /sdlc\.ts wiki init/)
})

test('init skill: installs the full copy by default (skills, agents, hooks and formats in the repo); --plugin is the opt-in single copy', () => {
  assert.match(skill, /from `\.rig\/templates\/readme-rig\.md`/)
  // 2026-11-23 rig_v1_test: the plugin-only default left no skill, agent or hook in the target, and the report named no path.
  assert.match(skill, /sdlc\.ts init --full`, adding `--workflows`/)
  assert.doesNotMatch(skill, /sdlc\.ts init --plugin`/, 'no step runs --plugin by default')
  assert.match(skill, /prints an inventory: quote it in full/)
  assert.match(skill, /in `\.claude\/commands\/rig\/` and is typed `\/rig:x`/)
  assert.match(skill, /Map \(directories[^\n]*`\.rig\/sensors\.json`[^\n]*`\.rig\/guides\/`[^\n]*`\.claude\/commands\/rig\/`/)
})

test('init skill: the 2026-10-25 shop_app --quick run gaps are closed in the text', () => {
  // The model wrote README.md with `{ printf; cat; } > README.md`, declared cart.cli:main with no cli.py, put PRD rules under
  // Conventions, ran wiki init on greenfield, left the --quick commit on master and was told to chart a sprint-0.md that did not exist.
  assert.match(skill, /files with Write \(never a redirect, `printf` or heredoc\)/)
  assert.match(skill, /Every entry point the manifest declares[^\n]*exists and the smoke test runs it/)
  assert.match(skill, /Conventions and Gotchas describe only files that exist on disk after the scaffold and the rules that code already follows/)
  const greenfield = skill.slice(skill.indexOf('## Greenfield'), skill.indexOf('## Both'))
  assert.match(greenfield, /Skip the Brownfield \*\*Wiki\*\* step/)
  assert.match(skill, /Under `--defaults` and `--quick` do not commit[^\n]*`git branch -m main` first when the repo has no commits and is not on `main`/)
  assert.match(skill, /docs\/prd\/sprint-<n>-<title>\.md`[^\n]*`Next: \/rig:chart 1 @docs\/prd\/sprint-1-cart\.md`/)
})

test('init and the README block name docs/prd/sprint-0/prd.md, the folder per sprint', () => {
  const tpl = fs.readFileSync(path.resolve(import.meta.dirname, '../templates/readme-rig.md'), 'utf8')
  for (const t of [skill, tpl]) {
    assert.match(t, /docs\/prd\/sprint-0\/prd\.md/)
    assert.doesNotMatch(t, /docs\/prd\/sprint-0\.md/)
  }
})

test('init sets up the review gates: asks in full mode, prints the commands under --quick and --defaults, never sets rung 3', () => {
  assert.match(skill, /init --protect --dry/)
  assert.match(skill, /AskUserQuestion[^\n]*required checks[\s\S]*init --protect`/)
  assert.match(skill, /risk\.enforce[\s\S]*init --enforce/)
  assert.match(skill, /never set(s)? rung 3|rung 3 is never set/i)
})

test('the scaffold Makefile gets a types target when the stack has a types sensor, and the README never calls .rig/.gitignore uncommitted', () => {
  const root = (f: string): string => fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8')
  assert.match(root('skills/init/SKILL.md'), /plus a `types` target when the stack pack has a `types` sensor/)
  assert.doesNotMatch(root('templates/readme-rig.md'), /`\.rig\/\.gitignore`[^|]*\| Local gate state, never committed/)
})

test('init skill: the next step is chart then approve; the chart writes the test plan and the architect fills brief.md (2026-11-22 rig_v1_test)', () => {
  const tpl = fs.readFileSync(path.resolve(import.meta.dirname, '../templates/readme-rig.md'), 'utf8')
  const next = skill.slice(skill.indexOf('**Greenfield, or any repo with a PRD:**'))
  assert.doesNotMatch(next, /\/rig:testplan/, 'the chart runs the test plan as its step 4')
  assert.doesNotMatch(next + tpl, /put the product brief in/i, 'the architect fills brief.md at chart')
  assert.match(next, /then `\/rig:approve chart-0`/)
  assert.match(next, /a PRD already elsewhere in the repo[^\n]*names that path/)
})

test('init skill: a greenfield python scaffold owns its tools (dev dependency group, uv sync, uv run), so no sensor needs a global install', () => {
  const greenfield = skill.slice(skill.indexOf('## Greenfield'), skill.indexOf('## Both'))
  assert.match(greenfield, /\[dependency-groups\]/)
  assert.match(greenfield, /`uv sync`/)
  assert.match(greenfield, /`uv\.lock`/)
  assert.match(greenfield, /never install a tool globally/)
  assert.match(skill, /allowed-tools:[^\n]*Bash\(uv sync\*\)[^\n]*Bash\(uv run \*\)/)
})

test('init skill: the tool check it instructs (command -v) is allowed, so an unattended run can say which sensor tool is missing', () => {
  assert.match(skill, /check each sensor's tool with `command -v`/)
  assert.match(skill, /allowed-tools:[^\n]*Bash\(command -v \*\)/)
})
