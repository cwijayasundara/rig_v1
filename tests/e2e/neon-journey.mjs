// Integration test for Approach A (plugin-only, zero vendored .rig/bin/) using real PRDs:
//   greenfield: /Users/cwijayasundaragmail.com/Documents/learning_101/rig_v1_test/docs/sprint0/prd.md
//   brownfield: /Users/cwijayasundaragmail.com/Documents/learning_101/rig_v1_test/docs/sprint1/prd.md
// Usage: node tests/e2e/neon-journey.mjs [--sprint0 <path>] [--sprint1 <path>] [--keep]
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { Checks } from './lib/checks.mjs'
import { arg } from '../../eval/lib/cli.mjs'

const HERE = import.meta.dirname
const PLUGIN = path.resolve(HERE, '../..')
const SPRINT0_PRD = arg('sprint0', '/Users/cwijayasundaragmail.com/Documents/learning_101/rig_v1_test/docs/sprint0/prd.md')
const SPRINT1_PRD = arg('sprint1', '/Users/cwijayasundaragmail.com/Documents/learning_101/rig_v1_test/docs/sprint1/prd.md')
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const dir = path.resolve(arg('out', path.join(HERE, 'out', 'neon-journey', stamp)))
const c = new Checks('neon plugin-only journey (greenfield + brownfield)')

for (const [label, file] of [['sprint0 PRD', SPRINT0_PRD], ['sprint1 PRD', SPRINT1_PRD]]) {
  if (!fs.existsSync(file)) {
    console.error(`Missing ${label}: ${file}`)
    process.exit(2)
  }
}

fs.mkdirSync(dir, { recursive: true })
const { VIRTUAL_ENV: _v, NODE_TEST_CONTEXT: _n, CLAUDE_PROJECT_DIR: _p, SDLC_HUMAN: _h, GITHUB_EVENT_PATH: _e, ...BASE } = process.env
const env = {
  ...BASE,
  CLAUDE_PROJECT_DIR: dir,
  RIG_PLUGIN_ROOT: PLUGIN,
  GIT_AUTHOR_NAME: 'Neon',
  GIT_AUTHOR_EMAIL: 'neon@example.com',
  GIT_COMMITTER_NAME: 'Neon',
  GIT_COMMITTER_EMAIL: 'neon@example.com',
}

const run = (cmd, args, o = {}) => {
  const r = spawnSync(cmd, args, { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000, ...o, env: { ...env, ...o.env } })
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}
const git = (...a) => run('git', a)
const S = (args, o = {}) => run(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(PLUGIN, 'scripts/sdlc.ts'), ...args], { ...(o.human ? { env: { SDLC_HUMAN: '1' } } : {}) })
const tail = (t, n = 3) => t.trim().split('\n').slice(-n).join(' | ').slice(0, 400)
const write = (rel, text) => { const p = path.join(dir, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text) }
const step = async (name, r, want) => { await c.check(name, () => (r.code === 0 && want.test(r.out)) || `exit ${r.code}: ${tail(r.out)}`); return r.code === 0 && want.test(r.out) }

// 1. Scaffold repo & run Approach A plugin-only init
git('init', '-q', '-b', 'main')
write('pyproject.toml', '[project]\nname = "simple-cart-api"\nversion = "0.1.0"\nrequires-python = ">=3.12"\n')
write('src/cart/__init__.py', '')
write('tests/__init__.py', '')
write('tests/test_smoke.py', 'import unittest\n\nclass TestSmoke(unittest.TestCase):\n    def test_smoke(self):\n        self.assertTrue(True)\n')
git('add', '.')
git('commit', '-q', '-m', 'chore: initial scaffold')

await step('init --plugin --stack python succeeds', S(['init', '--plugin', '--stack', 'python']), /git hooks installed/)
await c.check('approach A: zero .rig/bin/ scripts vendored', () => !fs.existsSync(path.join(dir, '.rig/bin')) || '.rig/bin exists')
await c.check('approach A: reusable action.yml exists in plugin root', () => fs.existsSync(path.join(PLUGIN, 'action.yml')) || 'action.yml missing')
await c.check('approach A: git pre-commit hook resolves RIG_PLUGIN_ROOT', () => fs.readFileSync(path.join(dir, '.rig/githooks/pre-commit'), 'utf8').includes('RIG_PLUGIN_ROOT') || 'missing RIG_PLUGIN_ROOT')
await c.check('approach A: .claude/settings.json has permissions and no duplicate hooks', () => {
  const s = JSON.parse(fs.readFileSync(path.join(dir, '.claude/settings.json'), 'utf8'))
  return (s.permissions?.deny?.length > 0 && !s.hooks) || 'unexpected settings.json'
})

// Keep sensors lightweight so this test runs fast with no network/uv downloads required
const sensorsPath = path.join(dir, '.rig/sensors.json')
const reg = JSON.parse(fs.readFileSync(sensorsPath, 'utf8'))
reg.sensors = reg.sensors.filter(s => s.builtin)
reg.sensors.push({ id: 'unit', cmd: 'python3 -m unittest discover -s tests -p "test_*.py"', cadence: 'ci', blocks: true, enabled: true, guide: 'All unit tests must pass.' })
fs.writeFileSync(sensorsPath, JSON.stringify(reg, null, 2) + '\n')
await step('sync updates CLAUDE.md guides block for sensors.json', S(['sync']), /written|synced|up to date/i)

git('add', '.rig', '.claude', 'CLAUDE.md')
await step('init commit passes plugin-only git hook', git('commit', '-m', 'chore: init rig plugin-only'), /init rig plugin-only/)

// 2. Greenfield: Sprint 0 (FR-1 add item, FR-2 get item by id)
write('.rig/product/sprints/sprint-0/prd.md', fs.readFileSync(SPRINT0_PRD, 'utf8'))
await step('sprint 0 (greenfield): PRD is in rig format', S(['prd', 'check', '0']), /in format/)
await step('sprint 0 (greenfield): ledger generated from PRD', S(['prd', 'ledger', '0']), /row\(s\) from prd\.md/)
git('add', '.rig/product/sprints/sprint-0')
git('commit', '-q', '-m', 'docs: sprint 0 prd and ledger')

await step('sprint 0: start change add-and-get-item', S(['new', 'add-and-get-item', '--type', 'feature', '--title', 'Add and get cart items']), /is the active change/)
write('.rig/changes/add-and-get-item/spec.md', `# Spec: Add and get cart items

## Behaviours
- B1 (FR-1, AC-1.1, AC-1.2, DR-1, DR-2, DR-3): POST /cart/items stores trimmed name, quantity, price_cents with incrementing integer id starting at 1 and returns 201.
- B2 (FR-1, AC-1.3, AC-1.4, AC-1.5, DR-4): Invalid name, quantity < 1, or price_cents < 0 returns 422 and stores nothing.
- B3 (FR-2, AC-2.1, AC-2.2, AC-2.3): GET /cart/items/{item_id} returns 200 for existing item, 404 for unknown id, 422 for non-integer id.

## Blast radius
- src/cart/store.py
- tests/test_sprint0.py

## Out of scope
- Listing all items (sprint 1).

## Open questions
none
`)
write('.rig/changes/add-and-get-item/plan.md', `# Plan: Add and get cart items

## Files
- src/cart/store.py
- tests/test_sprint0.py

## Interfaces
- CartStore.add_item(name: str, quantity: int, price_cents: int) -> dict
- CartStore.get_item(item_id: int) -> dict

## Phases
- [ ] Write failing tests for B1, B2, B3 and implement CartStore
`)
await step('sprint 0: approve --check passes', S(['approve', 'add-and-get-item', '--check']), /can be approved/)
await step('sprint 0: human approves change', S(['approve', 'add-and-get-item'], { human: true }), /^approved /m)

git('checkout', '-q', '-b', 'sdlc/add-and-get-item')
write('tests/test_sprint0.py', `import unittest
from src.cart.store import CartStore, NotFoundError, ValidationError

class TestSprint0(unittest.TestCase):
    def test_B1_AC_1_1_add_and_increment(self):
        s = CartStore()
        a = s.add_item(" Coffee beans ", 2, 850)
        b = s.add_item("Coffee beans", 2, 850)
        self.assertEqual(a, {"id": 1, "name": "Coffee beans", "quantity": 2, "price_cents": 850})
        self.assertEqual(b["id"], 2)

    def test_B2_AC_1_3_validation(self):
        s = CartStore()
        with self.assertRaises(ValidationError):
            s.add_item("   ", 1, 100)
        with self.assertRaises(ValidationError):
            s.add_item("Tea", 0, 100)
        with self.assertRaises(ValidationError):
            s.add_item("Tea", 1, -1)

    def test_B3_AC_2_1_get_item(self):
        s = CartStore()
        created = s.add_item("Coffee beans", 2, 850)
        self.assertEqual(s.get_item(1), created)
        with self.assertRaises(NotFoundError):
            s.get_item(999)
`)
await step('sprint 0: red tests fail before implementation', S(['run', '--expect-fail', '--', 'python3 -m unittest discover -s tests -p "test_*.py"']), /exit [1-9]/)
await step('sprint 0: tests-freeze commits red tests through plugin-only git hook', S(['tests-freeze', 'add-and-get-item']), /froze \d+ file/)

write('src/cart/store.py', `class ValidationError(ValueError):
    pass

class NotFoundError(KeyError):
    pass

class CartStore:
    def __init__(self) -> None:
        self._items: dict[int, dict] = {}
        self._next_id = 1

    def add_item(self, name: str, quantity: int, price_cents: int) -> dict:
        if not isinstance(name, str) or not name.strip():
            raise ValidationError("name must be a non-empty string")
        if type(quantity) is not int or quantity < 1:
            raise ValidationError("quantity must be an integer >= 1")
        if type(price_cents) is not int or price_cents < 0:
            raise ValidationError("price_cents must be an integer >= 0")
        item = {"id": self._next_id, "name": name.strip(), "quantity": quantity, "price_cents": price_cents}
        self._items[self._next_id] = item
        self._next_id += 1
        return dict(item)

    def get_item(self, item_id: int) -> dict:
        if type(item_id) is not int:
            raise ValidationError("item_id must be an integer")
        if item_id not in self._items:
            raise NotFoundError("Item not found")
        return dict(self._items[item_id])
`)
await step('sprint 0: tests pass after implementation', S(['run', '--', 'python3 -m unittest discover -s tests -p "test_*.py"']), /exit 0/)
await step('sprint 0: verify passes', S(['verify', 'add-and-get-item']), /verify\.json: pass/)
git('add', 'src/cart/store.py', '.rig/changes/add-and-get-item')
await step('sprint 0: implementation commit passes plugin-only git hook', git('commit', '-m', 'feat(cart): add and get items'), /add and get items/)
git('checkout', '-q', 'main')
await step('sprint 0: merge to main', git('merge', '--no-ff', '-m', 'Merge sdlc/add-and-get-item', 'sdlc/add-and-get-item'), /Merge made|Already up to date/)

// 3. Brownfield: Sprint 1 (FR-3 list all items)
write('.rig/product/sprints/sprint-1/prd.md', fs.readFileSync(SPRINT1_PRD, 'utf8'))
await step('sprint 1 (brownfield): PRD is in rig format', S(['prd', 'check', '1']), /in format/)
await step('sprint 1 (brownfield): ledger generated from PRD', S(['prd', 'ledger', '1']), /row\(s\) from prd\.md/)
git('add', '.rig/product/sprints/sprint-1')
git('commit', '-q', '-m', 'docs: sprint 1 prd and ledger')

await step('sprint 1: start change list-items', S(['new', 'list-items', '--type', 'feature', '--title', 'List all cart items']), /is the active change/)
write('.rig/changes/list-items/spec.md', `# Spec: List all cart items

## Behaviours
- B1 (FR-3, AC-3.1, AC-3.2, AC-3.3, AC-3.4): GET /cart/items returns [] when empty, or all items ordered by id ascending without mutating the cart.

## Blast radius
- src/cart/store.py
- tests/test_sprint1.py

## Out of scope
- Pagination, filtering, totals.

## Open questions
none
`)
write('.rig/changes/list-items/plan.md', `# Plan: List all cart items

## Files
- src/cart/store.py
- tests/test_sprint1.py

## Interfaces
- CartStore.list_items() -> list[dict]

## Phases
- [ ] Write failing tests for B1 and implement CartStore.list_items
`)
await step('sprint 1: approve --check passes', S(['approve', 'list-items', '--check']), /can be approved/)
await step('sprint 1: human approves change', S(['approve', 'list-items'], { human: true }), /^approved /m)

git('checkout', '-q', '-b', 'sdlc/list-items')
write('tests/test_sprint1.py', `import unittest
from src.cart.store import CartStore

class TestSprint1(unittest.TestCase):
    def test_B1_AC_3_1_empty_and_ordered(self):
        s = CartStore()
        self.assertEqual(s.list_items(), [])
        a = s.add_item("Coffee beans", 2, 850)
        b = s.add_item("Tea", 1, 300)
        self.assertEqual(s.list_items(), [a, b])
        self.assertEqual(s.list_items(), [a, b])
`)
await step('sprint 1: red tests fail before implementation', S(['run', '--expect-fail', '--', 'python3 -m unittest discover -s tests -p "test_*.py"']), /exit [1-9]/)
await step('sprint 1: tests-freeze commits red tests through plugin-only git hook', S(['tests-freeze', 'list-items']), /froze \d+ file/)

const prevStore = fs.readFileSync(path.join(dir, 'src/cart/store.py'), 'utf8')
write('src/cart/store.py', `${prevStore}
    def list_items(self) -> list[dict]:
        return [dict(self._items[k]) for k in sorted(self._items)]
`)
await step('sprint 1: all sprint 0 + sprint 1 tests pass', S(['run', '--', 'python3 -m unittest discover -s tests -p "test_*.py"']), /exit 0/)
await step('sprint 1: verify passes', S(['verify', 'list-items']), /verify\.json: pass/)
git('add', 'src/cart/store.py', '.rig/changes/list-items')
await step('sprint 1: implementation commit passes plugin-only git hook', git('commit', '-m', 'feat(cart): list all items'), /list all items/)
git('checkout', '-q', 'main')
await step('sprint 1: merge to main', git('merge', '--no-ff', '-m', 'Merge sdlc/list-items', 'sdlc/list-items'), /Merge made|Already up to date/)

c.print()
if (!process.argv.includes('--keep')) fs.rmSync(dir, { recursive: true, force: true })
process.exit(c.failed.length ? 1 : 0)
