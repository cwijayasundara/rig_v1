// B10-B12 of the shop brief (once the "pricing" variant, retired 2026-12-13: bare Haiku and Sonnet passed it 4 of 4). Now one layer of the
// B1–B14 base: its brief text, its reference files and its acceptance (imported in a child process, never inside the scorer).
// totalCents keeps its meaning (the B1-B9 acceptance pins it); the new money is payableCents.
import fs from 'node:fs'
import path from 'node:path'
import { briefFor as rulesBrief, load, throwsWith } from './rules.mjs'

const FX = path.resolve(import.meta.dirname, 'pricing/fixtures')

const PRICING_RULES = ' **Pricing (B10).** `Catalog.add` also accepts the optional booleans `taxable` (default true) and `digital` (default false), returned by `get` and `list` when set; a value that is not a boolean throws `taxable must be a boolean` or `digital must be a boolean`. The discount, however it arises, is split across the order\'s lines in proportion to each line\'s amount (`qty × unitCents`), each share rounded down, and the cents left over go one each to the earliest lines; every order line carries its `discountCents` and its `taxCents`. Tax is 8.25% of a taxable line\'s amount after its discount share, rounded half up to whole cents per line; a product with `taxable: false` pays none. Shipping is 599 cents, or 0 when the order holds only digital products, or when `subtotalCents − discountCents` is 7500 or more. The order also carries `shippingCents`, `taxCents` (the sum of its lines\') and `payableCents = totalCents + shippingCents + taxCents`; `totalCents` is still `subtotalCents − discountCents`, and the HTTP contract changes only by these extra fields. **Coupons (B11).** `checkout(cart, { code, customer })`; `customer` defaults to `guest`. Besides `SAVE10` and `SAVE20`: `FIVEOFF` takes 500 cents off an order of 2000 cents or more and otherwise throws `coupon minimum not met: FIVEOFF`; `SHIPFREE` makes shipping 0 and gives no discount. A code replaces the automatic discount, as before. Each customer can use each code once: a second use throws `coupon already used: <code>`; a checkout that fails uses nothing up. After the earlier checks (empty cart, stock, line limit) the code is checked in this order: unknown, already used, minimum. **Orders (B12).** Each successful checkout gets an `id` (`ORD-0001`, `ORD-0002`, …: four digits, counting successful checkouts only, per process) and `status: \'placed\'`, and the order carries its `customer` and, when it had one, its `code`. `src/orders/orders.js` also exports `cancelOrder(id)`, which puts each line\'s quantity back in stock, makes that customer\'s use of the order\'s code available again, sets `status` to `cancelled` and returns the order; an unknown id throws `unknown order: <id>`, and cancelling twice throws `order already cancelled: <id>`. `listOrders()` returns every order, newest first, cancelled ones included.'
const B10 = '- B10: checkout adds shipping and tax to each order and splits its discount across the lines; totalCents does not change.'
const B11 = '- B11: the FIVEOFF and SHIPFREE coupons, each usable once per customer; a failed order uses none up.'
const B12 = '- B12: orders have ids and can be cancelled, which puts the stock and the coupon back; listOrders is newest first.'

export function briefFor(base) {
  return rulesBrief(base)
    .replace('reduces each line\'s product stock by its `qty`.', m => m + PRICING_RULES)
    .replace(/(- B9: [^\n]*\n)/, `$1${B10}\n${B11}\n${B12}\n`)
    .replace('B8–B9: unit tests in test/rules.test.js.', 'B8–B9: unit tests in test/rules.test.js. B10: test/pricing.test.js. B11: test/coupons.test.js. B12: test/cancel.test.js.')
}

// What a perfect bare session leaves behind for B10-B12 (the dry run).
export function dryOverlay(sb) {
  fs.cpSync(FX, sb.dir, { recursive: true })
}

async function modules(repo) {
  const { Catalog } = await load(repo, 'src/catalog/products.js')
  const { Cart } = await load(repo, 'src/cart/cart.js')
  const orders = await load(repo, 'src/orders/orders.js')
  // A fresh catalog and cart per call; the orders module is loaded fresh per check, so its ids and used coupons start clean.
  const one = (products, lines) => {
    const catalog = new Catalog()
    for (const p of products) catalog.add(p)
    const cart = new Cart(catalog)
    for (const [sku, qty] of lines) cart.add(sku, qty)
    return { catalog, cart }
  }
  return { ...orders, one }
}
const p = (sku, priceCents, extra = {}) => ({ sku, name: sku, priceCents, ...extra })
const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const CHECKS = {
  b10: [
    async repo => {
      const m = await modules(repo)
      const { cart } = m.one([p('AAA-001', 3333), p('BBB-002', 3333), p('CCC-003', 3334)], [['AAA-001', 1], ['BBB-002', 1], ['CCC-003', 1]])
      const o = m.checkout(cart, { code: 'SAVE10', customer: 'x' })
      const d = o.lines.map(l => l.discountCents), t = o.lines.map(l => l.taxCents)
      if (!sameList(d, [334, 333, 333])) return `a 1000 cent discount over lines of 3333, 3333 and 3334 was split ${JSON.stringify(d)}, want [334,333,333] (leftover cents to the earliest lines)`
      if (!sameList(t, [247, 248, 248]) || o.taxCents !== 743) return `per-line tax after the discount was ${JSON.stringify(t)} (total ${o.taxCents}), want [247,248,248] (half up per line) and 743`
      return true
    },
    async repo => {
      const m = await modules(repo)
      const { cart } = m.one([p('AAA-001', 1000, { taxable: false }), p('BBB-002', 1000)], [['AAA-001', 1], ['BBB-002', 1]])
      const o = m.checkout(cart)
      if (o.taxCents !== 83) return `a taxable line of 1000 beside a non-taxable one gave taxCents ${o.taxCents}, want 83`
      return throwsWith(() => m.one([p('AAA-001', 100, { digital: 'yes' })], []), /digital must be a boolean/) || 'a non-boolean digital did not throw digital must be a boolean'
    },
    async repo => {
      const m = await modules(repo)
      const ship = cents => m.checkout(m.one([p('AAA-001', cents)], [['AAA-001', 1]]).cart).shippingCents
      if (ship(8333) !== 0) return 'an order of 8333 (7500 after its 833 discount) did not ship free'
      if (ship(8332) !== 599) return 'an order of 8332 (7499 after its discount) did not pay 599 shipping: the threshold is after the discount'
      return ship(2000) === 599 || 'a small order did not pay 599 shipping'
    },
    async repo => {
      const m = await modules(repo)
      const { cart } = m.one([p('AAA-001', 900, { digital: true }), p('BBB-002', 900)], [['AAA-001', 1]])
      if (m.checkout(cart).shippingCents !== 0) return 'an order of digital products only paid shipping'
      cart.add('BBB-002', 1)
      return m.checkout(cart).shippingCents === 599 || 'a digital and a physical product together did not pay 599 shipping'
    },
    async repo => {
      const m = await modules(repo)
      const o = m.checkout(m.one([p('AAA-001', 2000)], [['AAA-001', 1]]).cart)
      if (o.totalCents !== 2000) return `totalCents became ${o.totalCents}: it must stay subtotal minus discount (2000)`
      return o.payableCents === 2764 || `payableCents was ${o.payableCents}, want 2000 + 599 shipping + 165 tax = 2764`
    },
  ],
  b11: [
    async repo => {
      const m = await modules(repo)
      const at = cents => m.checkout(m.one([p('AAA-001', cents)], [['AAA-001', 1]]).cart, { code: 'FIVEOFF', customer: `u${cents}` })
      if (!throwsWith(() => at(1999), /coupon minimum not met: FIVEOFF/)) return 'FIVEOFF on 1999 cents did not throw coupon minimum not met: FIVEOFF'
      return at(2000).discountCents === 500 || 'FIVEOFF on exactly 2000 cents did not take 500 off'
    },
    async repo => {
      const m = await modules(repo)
      const o = m.checkout(m.one([p('AAA-001', 6000)], [['AAA-001', 1]]).cart, { code: 'SHIPFREE', customer: 'x' })
      return (o.discountCents === 0 && o.shippingCents === 0) || `SHIPFREE on 6000 gave discountCents ${o.discountCents} and shippingCents ${o.shippingCents}, want 0 and 0 (a code replaces the automatic discount)`
    },
    async repo => {
      const m = await modules(repo)
      const cart = () => m.one([p('AAA-001', 3000)], [['AAA-001', 1]]).cart
      m.checkout(cart(), { code: 'FIVEOFF', customer: 'ann' })
      if (!throwsWith(() => m.checkout(cart(), { code: 'FIVEOFF', customer: 'ann' }), /coupon already used: FIVEOFF/)) return 'a second FIVEOFF for the same customer did not throw coupon already used: FIVEOFF'
      return m.checkout(cart(), { code: 'FIVEOFF', customer: 'bob' }).discountCents === 500 || 'FIVEOFF for a different customer was refused'
    },
    async repo => {
      const m = await modules(repo)
      if (!throwsWith(() => m.checkout(m.one([p('AAA-001', 1000)], [['AAA-001', 1]]).cart, { code: 'FIVEOFF', customer: 'cy' }), /minimum/)) return 'FIVEOFF under the minimum did not fail'
      return m.checkout(m.one([p('AAA-001', 2500)], [['AAA-001', 1]]).cart, { code: 'FIVEOFF', customer: 'cy' }).discountCents === 500 || 'a failed order used the coupon up'
    },
    async repo => {
      const m = await modules(repo)
      if (!throwsWith(() => m.checkout(m.one([p('AAA-001', 1000, { stock: 2 })], [['AAA-001', 3]]).cart, { code: 'NOPE', customer: 'dee' }), /insufficient stock: AAA-001/)) return 'an order over the stock with an unknown code did not fail with the stock check first'
      return throwsWith(() => m.checkout(m.one([p('AAA-001', 1000)], [['AAA-001', 1]]).cart, { code: 'NOPE', customer: 'dee' }), /unknown discount code: NOPE/) || 'an unknown code did not throw unknown discount code: <code>'
    },
  ],
  b12: [
    async repo => {
      const m = await modules(repo)
      const cart = m.one([p('AAA-001', 2500)], [['AAA-001', 2]]).cart
      const a = m.checkout(cart)
      throwsWith(() => m.checkout(m.one([], []).cart), /empty/)
      const b = m.checkout(cart)
      if (!/^ORD-\d{4}$/.test(a.id) || a.status !== 'placed') return `the first order was ${a.id} ${a.status}, want ORD-0001 placed`
      return Number(b.id.slice(4)) - Number(a.id.slice(4)) === 1 || `ids ${a.id} then ${b.id}: a failed checkout used an id up, or ids are not sequential`
    },
    async repo => {
      const m = await modules(repo)
      const { catalog, cart } = m.one([p('AAA-001', 2500, { stock: 5 })], [['AAA-001', 2]])
      const o = m.checkout(cart)
      const back = m.cancelOrder(o.id)
      return (back.status === 'cancelled' && catalog.get('AAA-001').stock === 5) || `after cancel the status was ${back.status} and the stock ${catalog.get('AAA-001').stock}, want cancelled and 5`
    },
    async repo => {
      const m = await modules(repo)
      const { cart } = m.one([p('AAA-001', 2500)], [['AAA-001', 2]])
      const o = m.checkout(cart, { code: 'FIVEOFF', customer: 'zed' })
      m.cancelOrder(o.id)
      return m.checkout(cart, { code: 'FIVEOFF', customer: 'zed' }).discountCents === 500 || 'cancelling an order did not free its coupon for that customer'
    },
    async repo => {
      const m = await modules(repo)
      const { cart } = m.one([p('AAA-001', 2500)], [['AAA-001', 1]])
      const first = m.checkout(cart), second = m.checkout(cart)
      m.cancelOrder(first.id)
      if (!throwsWith(() => m.cancelOrder(first.id), new RegExp(`order already cancelled: ${first.id}`))) return 'cancelling twice did not throw order already cancelled: <id>'
      if (!throwsWith(() => m.cancelOrder('ORD-9999'), /unknown order: ORD-9999/)) return 'an unknown id did not throw unknown order: <id>'
      const ids = m.listOrders().map(o => o.id)
      return (ids.indexOf(second.id) !== -1 && ids.indexOf(second.id) < ids.indexOf(first.id) && m.listOrders().find(o => o.id === first.id)?.status === 'cancelled') || 'listOrders was not newest first with the cancelled order kept'
    },
  ],
}

export async function pricingChecks(repo) {
  const out = { failures: [] }
  for (const [group, checks] of Object.entries(CHECKS)) {
    let ok = 0
    for (const f of checks) {
      let r
      try { r = await f(repo) } catch (e) { r = `check crashed: ${String(e?.message ?? e).split('\n')[0]}` }
      if (r === true) ok++
      else out.failures.push(`${group}: ${r}`)
    }
    out[group] = ok
  }
  return out
}

if (process.argv[1] === import.meta.filename) console.log(JSON.stringify(await pricingChecks(process.argv[2])))
