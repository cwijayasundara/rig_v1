// `sdlc workshop [<sprint>]` (design 2026-12-19-adoption-extras-design.md): the AI-native SDLC article's first-team prep list (Step 3), each
// item marked from files where files can say, and left to a person where they cannot. It never blocks and always exits 0: a rig that fails a
// team for a missing item is a rig people leave. Zero dependencies.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, exists, read, out, skillRef, type Args } from './core.ts'
import { testplanDir } from './product.ts'
import { sprintsKnown } from './chart.ts'
import { parseCases } from './chartcheck.ts'

type Mark = 'x' | ' ' | '?' // checked from files, not met, only a person can confirm
export type Item = { mark: Mark; what: string; how: string }

// Installed policies are skills named policy-*; the template's owner is a <placeholder> until a team names one.
export function policyOwners(): { name: string; owner: string | null }[] {
  const dir = path.join(ROOT, '.claude', 'skills')
  if (!exists(dir)) return []
  return fs.readdirSync(dir).filter(n => n.startsWith('policy-')).sort().map(name => {
    const owner = /^owner:[ \t]*(.+?)[ \t]*$/m.exec(read(path.join(dir, name, 'SKILL.md')))?.[1] ?? ''
    return { name, owner: owner && !owner.startsWith('<') ? owner : null }
  })
}

export function workshopItems(n: number | null): Item[] {
  const cases = n === null ? [] : parseCases(read(path.join(testplanDir(n), 'cases.md'))).filter(c => c.expected.trim() && c.expected.trim() !== '-')
  const data = n !== null && exists(path.join(testplanDir(n), 'data')) && fs.readdirSync(path.join(testplanDir(n), 'data')).length > 0
  const policies = policyOwners(), unowned = policies.filter(p => !p.owner)
  const chart = n === null ? `no sprint is charted yet: ${skillRef('chart')} <N> @<prd>` : `add them to .rig/product/sprints/sprint-${n}/testplan/cases.md`
  return [
    { mark: '?', what: 'one core feature on an existing repo, its product owner present, a pod of four to six (not a PRD of eight features, not a one-person change)', how: 'confirm with the team' },
    { mark: cases.length >= 10 ? 'x' : ' ', what: `10 or more cases with an expected result (${cases.length} found)`, how: chart },
    { mark: data ? 'x' : ' ', what: 'real, masked example data for the system inputs (testplan/data/ is not empty)', how: n === null ? chart : `put masked samples under .rig/product/sprints/sprint-${n}/testplan/data/` },
    { mark: !policies.length ? '?' : unowned.length ? ' ' : 'x', what: policies.length ? `policies and standards in the repo each name an owner${unowned.length ? ` (no owner: ${unowned.map(p => p.name).join(', ')})` : ''}` : 'policies and standards in the repo, each with a named owner (none found under .claude/skills/policy-*)', how: 'set owner: in each policy skill, or confirm there are none' },
    { mark: exists(path.join(ROOT, '.github/workflows/rig-check.yml')) ? 'x' : ' ', what: 'repo and CI are set up for everyone (rig-check CI installed)', how: 'copy templates/rig-check.yml to .github/workflows/' },
    { mark: '?', what: 'a way to deploy to production, and repo and CI access for every participant', how: 'confirm with the team' },
    { mark: '?', what: 'security, single sign-on and connector approvals for the tools and systems the team will use', how: 'confirm with your security lead' },
    { mark: '?', what: 'everyone on site (or one person shares the screen and parallel work stops), and this list checked together two days before', how: 'schedule it' },
  ]
}

export function workshopText(items: Item[], n: number | null): string {
  return [`workshop prep${n === null ? '' : ` for sprint ${n}`} (Step 3 of "The path to an AI-native SDLC"): [x] checked from files, [ ] not met, [?] a person confirms`,
    ...items.map(i => `[${i.mark}] ${i.what}${i.mark === 'x' ? '' : ` -> ${i.how}`}`),
    'If a document or test case is missing, change the use case rather than hold the workshop.'].join('\n')
}

export function cmdWorkshop(args: Args): void {
  const given = Number(args.pos[0])
  const n = Number.isInteger(given) && given > 0 ? given : (sprintsKnown().at(-1) ?? null)
  out(args.opt.json ? JSON.stringify(workshopItems(n)) : workshopText(workshopItems(n), n))
}
