// The reference repo: a finished Python journey sandbox, cloned with its history into a clean folder a teammate can push and clone.
// Local paths in tracked text files are replaced (binary files are left as they are), the clone forgets the sandbox as its origin,
// and one commit adds REFERENCE.md. It is generated, never edited by hand: re-run `python-journey.mjs --reference DIR`.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  GIT_AUTHOR_NAME: 'Journey', GIT_AUTHOR_EMAIL: 'journey@example.com', GIT_COMMITTER_NAME: 'Journey', GIT_COMMITTER_EMAIL: 'journey@example.com',
}
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: ENV, maxBuffer: 64 * 1024 * 1024 })
const binary = buf => buf.subarray(0, 8000).includes(0)

export function exportReference({ from, to, replace, readme }) {
  if (fs.existsSync(to) && fs.readdirSync(to).length) throw new Error(`${to} is not empty`)
  git(path.dirname(path.resolve(to)), 'clone', '-q', '--no-local', path.resolve(from), path.resolve(to))
  git(to, 'remote', 'remove', 'origin')
  const pairs = replace.filter(([n]) => n).sort((a, b) => b[0].length - a[0].length)
  const rewritten = []
  for (const rel of git(to, 'ls-files', '-z').split('\0').filter(Boolean)) {
    const file = path.join(to, rel)
    if (!fs.statSync(file).isFile()) continue
    const buf = fs.readFileSync(file)
    if (binary(buf)) continue
    const before = buf.toString('utf8')
    const after = pairs.reduce((t, [n, r]) => t.split(n).join(r), before)
    if (after !== before) { fs.writeFileSync(file, after); rewritten.push(rel) }
  }
  fs.writeFileSync(path.join(to, 'REFERENCE.md'), readme)
  git(to, 'add', '-A')
  git(to, 'commit', '-q', '-m', 'docs: reference export')
  return { rewritten }
}

export const referenceReadme = ({ version, sha, change }) => `# rig reference repo

A small uv Python app built with rig from start to merge, so you can see every artefact rig leaves before trying it on your own code.
Sprint 0 built it greenfield (add, get and list items); sprint 1 is one brownfield change, \`${change}\`, on the built app.

- Made by rig ${version} (${sha}), replaying its recorded Python journey: the artefacts a model wrote, with the real tools and git hooks.
- The brownfield change's record (spec, plan, red proof, frozen tests, approvals) is in \`.rig/changes/${change}/\`; each sprint's chart is in \`.rig/product/sprints/\`, the API contracts in \`docs/contracts/\`.
- The run had no remote, so each "PR" is the change's merge commit on \`main\` (\`git log --merges\`).
- Local paths were replaced: \`<repo>\` is this repo's root, \`<rig>\` the rig checkout, \`~\` the home folder.
- After cloning, run \`node .rig/bin/sdlc.ts hooks install\` to wire the git hooks (a clone does not carry them).

Do not edit this repo by hand. To regenerate it, from a rig checkout: \`node tests/e2e/python-journey.mjs --reference DIR\`.
`
