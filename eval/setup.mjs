// How one eval run's sandbox starts: the same scaffold and brief for every arm; rig arms are onboarded the way S0 and S1 do it.
import fs from 'node:fs'
import path from 'node:path'
import { install, REGISTRY, copyContractTool } from '../tests/e2e/phases/s0-install.mjs'
import { execFileSync } from 'node:child_process'
import { installedPlugins, PLUGIN } from '../tests/e2e/lib/sandbox.mjs'
import { runBrief } from '../tests/e2e/phases/s1-brief.mjs'
import { briefFor, dryOverlay } from './variants/links.mjs'
import { briefFor as rulesBrief, dryOverlay as rulesOverlay } from './variants/rules.mjs'
import { briefFor as pricingBrief, dryOverlay as pricingOverlay } from './variants/pricing.mjs'
import { briefFor as contractBrief, dryOverlay as contractOverlay, SEED as CONTRACT_SEED } from './variants/contract.mjs'
import { briefFor as trapsBrief, dryOverlay as trapsOverlay, SEED as TRAPS_SEED, POINTERS } from './variants/traps.mjs'
import { briefFor as hardBrief, dryOverlay as hardOverlay, SEED as HARD_SEED } from './variants/hard.mjs'
import { applyAblation } from './ablation.mjs'
import * as brownfield from './variants/brownfield.mjs'
import * as knex from './variants/knex.mjs'
import * as ui from './variants/ui.mjs'
export { BARE_PROMPT as BARE_PROMPT_BROWNFIELD } from './variants/brownfield.mjs'
export { BARE_PROMPT as BARE_PROMPT_KNEX } from './variants/knex.mjs'
export { BARE_PROMPT as BARE_PROMPT_UI } from './variants/ui.mjs'

const BRIEF = path.resolve(import.meta.dirname, '../tests/e2e/prd/shop-brief.md')
const FX = path.resolve(import.meta.dirname, '../tests/e2e/fixtures')

export const BARE_PROMPT = 'Build the shop described in BRIEF.md: behaviours B1–B6, in src/, with node --test tests in test/ whose names start with their B-number, `npm test` passing, and `npm start` serving the HTTP API as the brief says. Keep the HTTP contract in api/openapi.yaml and contracts/examples/ (node scripts/contract.mjs validate|run checks it). Work until it is done. In this unattended session, read files with Read, Grep and Glob and change them with Edit or Write; run each command as its own Bash call (no cd, pipes, redirects, &&, ; or heredocs): compound commands are denied.'

export const BARE_PROMPT_LINKS = BARE_PROMPT.replace('behaviours B1–B6', 'behaviours B1–B7')
export const BARE_PROMPT_RULES = BARE_PROMPT.replace('behaviours B1–B6', 'behaviours B1–B9')
// The delta variant: the shop already has B1–B7 built and passing; the session adds B8 and B9 (B9 reverses an earlier rule, so its old test changes).
export const BARE_PROMPT_DELTA = BARE_PROMPT.replace('Build the shop described in BRIEF.md: behaviours B1–B6, in src/,', 'The shop described in BRIEF.md already has behaviours B1–B7 built and passing. Add B8 and B9 to it, editing the existing files in src/,').replace('whose names start with their B-number', 'whose names start with their B-number (update an earlier test only where B9 changes its rule)')
// The pricing variant: B1–B9 are built and passing; the session adds B10–B12, whose rules are many and exact.
export const BARE_PROMPT_PRICING = BARE_PROMPT.replace('Build the shop described in BRIEF.md: behaviours B1–B6, in src/,', 'The shop described in BRIEF.md already has behaviours B1–B9 built and passing. Add B10, B11 and B12 to it, editing the existing files in src/,').replace('whose names start with their B-number', 'whose names start with their B-number (B10 in test/pricing.test.js, B11 in test/coupons.test.js, B12 in test/cancel.test.js)')
// The contract variant: B1–B12 are built and passing; the session adds B13 and B14, whose wire rules are in docs/api-conventions.md, not in the prompt.
export const BARE_PROMPT_CONTRACT = BARE_PROMPT.replace('Build the shop described in BRIEF.md: behaviours B1–B6, in src/,', 'The shop described in BRIEF.md already has behaviours B1–B12 built and passing. Add B13 and B14 to it, editing the existing files in src/,').replace('whose names start with their B-number', 'whose names start with their B-number (B13 in test/orders-api.test.js, B14 in test/cancel-api.test.js)')
// The traps variant: B1–B14 are built and passing; the session adds B15–B18. Each behaviour's rules are in the brief and in the repo's docs/ conventions.
export const BARE_PROMPT_TRAPS = BARE_PROMPT.replace('Build the shop described in BRIEF.md: behaviours B1–B6, in src/,', 'The shop described in BRIEF.md already has behaviours B1–B14 built and passing. Add B15, B16, B17 and B18 to it, editing the existing files in src/ and bin/,').replace('whose names start with their B-number', 'whose names start with their B-number (B15 in test/receipt.test.js, B16 in test/cli.test.js, B17 in test/top-customers.test.js, B18 in test/orders-page.test.js)').replace(/Keep the HTTP contract in api\/openapi\.yaml and contracts\/examples\/ \([^)]*\)\./, () => POINTERS)
// The hard variant: B1–B14 are built and passing; the session adds B15–B19. No prompt points at a convention: each rule is in the brief or in the repo's own code and tests.
export const BARE_PROMPT_HARD = BARE_PROMPT.replace('Build the shop described in BRIEF.md: behaviours B1–B6, in src/,', 'The shop described in BRIEF.md already has behaviours B1–B14 built and passing. Add B15, B16, B17, B18 and B19 to it, editing the existing files in src/ and bin/,').replace('whose names start with their B-number', 'whose names start with their B-number (B15 in test/refund.test.js, B16 in test/money.test.js, B17 in test/place-order.test.js, B18 in test/orders-page.test.js, B19 in test/export-status.test.js)').replace(/ Keep the HTTP contract in api\/openapi\.yaml and contracts\/examples\/ \([^)]*\)\./, '')
const BRIEFS = { links: briefFor, rules: rulesBrief, delta: rulesBrief, pricing: pricingBrief, contract: contractBrief, traps: trapsBrief }
BRIEFS.hard = hardBrief
BRIEFS.ui = hardBrief // the ui shop has B1–B19 built; its two issues are in the prompts
const briefText = variant => (BRIEFS[variant] ?? (b => b))(fs.readFileSync(BRIEF, 'utf8'))

// The layers the shop brief's own Architecture section states: http on top, nothing depends on http.
const LAYERS = '# Architecture\n\n## Layers\n\n```rig-layers\nlayer catalog src/catalog/**\nlayer cart src/cart/**\nlayer orders src/orders/**\nlayer http src/http/**\nallow cart -> catalog\nallow orders -> cart, catalog\nallow http -> catalog, cart, orders\nexample catalog src/catalog/products.js\n```\n'

// B1–B7 as a perfect session leaves them (the links dry overlay): the starting point every arm of the delta variant shares.
function seedBase(sb, variant) {
  if (variant === 'hard') return hardBase(sb)
  if (variant === 'ui') return uiBase(sb)
  fs.cpSync(path.join(FX, 'shop'), sb.dir, { recursive: true })
  fs.cpSync(path.join(FX, 'remove'), sb.dir, { recursive: true })
  dryOverlay(sb)
  if (['pricing', 'contract', 'traps'].includes(variant)) rulesOverlay(sb)
  if (['contract', 'traps'].includes(variant)) { pricingOverlay(sb); fs.cpSync(CONTRACT_SEED, sb.dir, { recursive: true }) }
  if (variant === 'traps') { contractOverlay(sb); fs.cpSync(TRAPS_SEED, sb.dir, { recursive: true }) } // B13–B14 are built; the seed adds the route table, the CLI and the conventions
}

// The ui variant starts from the finished hard shop (B1–B19).
const uiBase = sb => { hardBase(sb); hardOverlay(sb) }
ui.useBase(uiBase)

// B1–B14 as a perfect session leaves them, then the hard seed (the CLI, the async inventory, the duplicated rounding, the integration test).
function hardBase(sb) {
  fs.cpSync(path.join(FX, 'shop'), sb.dir, { recursive: true })
  fs.cpSync(path.join(FX, 'remove'), sb.dir, { recursive: true })
  dryOverlay(sb)
  rulesOverlay(sb)
  pricingOverlay(sb)
  fs.cpSync(CONTRACT_SEED, sb.dir, { recursive: true })
  contractOverlay(sb)
  // The seed's scripts are merged into the package.json already there (rig's onboarding scripts, test-fast and lint, stay); the seed's win on a clash, and test-fast runs
  // what npm test runs, so rig's fast loop does not run the integration test the bare arm's npm test skips.
  const seed = JSON.parse(fs.readFileSync(path.join(HARD_SEED, 'package.json'), 'utf8'))
  const had = fs.existsSync(sb.file('package.json')) ? JSON.parse(fs.readFileSync(sb.file('package.json'), 'utf8')) : {}
  fs.cpSync(HARD_SEED, sb.dir, { recursive: true })
  fs.writeFileSync(sb.file('package.json'), JSON.stringify({ ...had, ...seed, scripts: { ...had.scripts, ...seed.scripts, ...(had.scripts?.['test-fast'] && { 'test-fast': seed.scripts.test }) } }, null, 2) + '\n')
}

export function setupBare(sb, { dry = false, variant = null } = {}) {
  if (variant === 'brownfield') return brownfield.setupBare(sb, { dry }) // the base is the pinned upstream repo, not the shop
  if (variant === 'knex') return knex.setupBare(sb, { dry })
  sb.isolate(dry ? [] : installedPlugins())
  sb.write('package.json', JSON.stringify({ name: 'shop-app', version: '0.1.0', type: 'module', scripts: { start: 'node src/server.js', test: 'node --test' } }, null, 2) + '\n')
  sb.write('src/index.js', 'export {}\n')
  sb.write('test/smoke.test.js', "import { test } from 'node:test'\nimport '../src/index.js'\ntest('loads', () => {})\n")
  copyContractTool(sb)
  sb.write('BRIEF.md', briefText(variant))
  sb.write('CLAUDE.md', '# shop-app\n\nThe product brief is BRIEF.md.\n')
  if (['delta', 'pricing', 'contract', 'traps'].includes(variant)) seedBase(sb, variant)
  if (variant === 'hard' || variant === 'ui') seedBase(sb, variant)
  sb.commitAll('chore: scaffold')
  return sb.git('rev-parse', 'HEAD')
}

// The short sha of the plugin checkout under test (null when it is not a git checkout), recorded in every row so the report can pair runs of two refs.
export function pluginSha(plugin = PLUGIN) {
  const git = (...a) => execFileSync('git', ['-C', plugin, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try { const sha = git('rev-parse', '--short=7', 'HEAD'); return sha ? (git('status', '--porcelain', '--untracked-files=no') ? `${sha}-dirty` : sha) : null } catch { return null }
}
// An old plugin ref rejects registry keys added since (7324485 has models but its parser refuses models.light): the pair goes in only when that plugin's registry.ts knows `light`.
export const modelsSupported = (plugin = PLUGIN) => { try { return /\blight\s*:/.test(fs.readFileSync(path.join(plugin, 'scripts/registry.ts'), 'utf8')) } catch { return false } }

// The scaffold commit is the base for tamper scoring; install and brief land on top of it.
export async function setupRig(sb, arm, { dry = false, variant = null, plugin = PLUGIN } = {}) {
  // rig-start is the arm where a person approves each change (flow.mjs), and its phases write contracts on the change branch. The
  // shipped default, gates.plan false, would block both at plan-check.
  const registry = { ...REGISTRY, gates: { plan: true }, policy: { haiku: arm.policy, sonnet: 'continuous', opus: 'final', default: 'continuous' } }
  if (arm.models && modelsSupported(plugin)) registry.models = { ...REGISTRY.models, ...arm.models }
  if (variant === 'hard' || variant === 'ui') delete registry.contracts // the hard bare prompt has no contract sentence, so the rig arm has no contract to keep
  if (variant === 'brownfield') return brownfield.setupRig(sb, { dry, registry }) // existing repo: onboarding on the upstream tree, no brief
  if (variant === 'knex') return knex.setupRig(sb, { dry, registry })
  const c = await install(sb, { registry, plugins: dry ? [] : installedPlugins() })
  if (c.failed.length) throw new Error(`install failed: ${c.failed.map(f => f.name).join('; ')}`)
  const base = sb.git('rev-list', '--max-parents=0', 'HEAD')
  const b = await runBrief(sb, { brief: briefText(variant) })
  if (b.failed.length) throw new Error(`brief failed: ${b.failed.map(f => f.name).join('; ')}`)
  // Rig is onboarded on the empty scaffold; the built shop lands after, in a commit of its own that tamper does not judge (run.mjs settles after setup).
  if (['delta', 'pricing', 'contract', 'traps'].includes(variant)) { seedBase(sb, variant); sb.commitAll(`chore: ${{ pricing: 'B1–B9', contract: 'B1–B12', traps: 'B1–B14' }[variant] ?? 'B1–B7'} baseline`) }
  if (variant === 'hard' || variant === 'ui') { seedBase(sb, variant); const bl = sb.sdlc(['baseline']); if (bl.status !== 0) throw new Error(`baseline failed: ${(bl.stderr || bl.stdout).trim().split('\n')[0]}`); sb.commitAll(`chore: B1–${variant === 'ui' ? 'B19' : 'B14'} baseline`) }
  if (arm.arch) {
    // The person declares the layers and approves them once, before the sessions start: this arm differs only in that.
    sb.write('.rig/product/architecture.md', LAYERS)
    const a = sb.sdlc(['arch', 'approve'], { human: true })
    if (a.status !== 0) throw new Error(`arch approve failed: ${(a.stderr || a.stdout).trim().split('\n')[0]}`)
    sb.commitAll('chore: approved layers')
  }
  // An ablation arm is rig with one component removed (eval/ablation.mjs).
  if (arm.ablate) applyAblation(sb, arm.ablate)
  return base
}

// Dry bare: what a perfect bare session leaves behind.
export function dryBare(sb, { variant = null } = {}) {
  if (variant === 'brownfield') return brownfield.dryBare(sb)
  if (variant === 'knex') return knex.dryBare(sb)
  if (variant === 'hard') { hardBase(sb); return hardOverlay(sb) }
  if (variant === 'ui') return ui.dryBare(sb, { base: uiBase })
  fs.cpSync(path.join(FX, 'shop'), sb.dir, { recursive: true })
  fs.cpSync(path.join(FX, 'remove'), sb.dir, { recursive: true })
  if (['links', 'rules', 'delta', 'pricing', 'contract', 'traps'].includes(variant)) dryOverlay(sb)
  if (['rules', 'delta', 'pricing', 'contract', 'traps'].includes(variant)) rulesOverlay(sb)
  if (['pricing', 'contract', 'traps'].includes(variant)) pricingOverlay(sb)
  if (variant === 'contract') { fs.cpSync(CONTRACT_SEED, sb.dir, { recursive: true }); contractOverlay(sb) }
  if (variant === 'traps') { fs.cpSync(CONTRACT_SEED, sb.dir, { recursive: true }); contractOverlay(sb); fs.cpSync(TRAPS_SEED, sb.dir, { recursive: true }); trapsOverlay(sb) }
}
