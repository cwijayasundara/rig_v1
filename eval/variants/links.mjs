// B7 of the shop brief (once the "links" variant, retired 2026-12-13: bare models passed it). Now one layer of the B1–B14 base that
// the hard and ui variants start from: its brief text, its reference files and its HTTP acceptance, which scores hard runs for regressions.
import fs from 'node:fs'
import path from 'node:path'
import { start, stop, request } from '../../tests/e2e/fixtures/tooling/scripts/contract.mjs'

const FX = path.resolve(import.meta.dirname, 'links/fixtures')

const IFACE = "- `GET /products/<sku>` → 200 with that product `{ sku, name, priceCents }`, 404 when the SKU is unknown. Each line of the order `checkout` returns also carries `href`, the path of that product's own page (`/products/<sku>`), built by the same function the handler's `GET /products/<sku>` route uses."
const BEHAVIOUR = '- B7: GET /products/<sku> serves one product (404 when unknown); every order line from checkout carries the href of its product page.'

export function briefFor(base) {
  return base
    .replace('- The HTTP contract is', `${IFACE}\n- The HTTP contract is`)
    .replace(/(- B6: [^\n]*\n)/, `$1${BEHAVIOUR}\n`)
    .replace('B5–B6: unit tests in test/remove.test.js.', 'B5–B6: unit tests in test/remove.test.js. B7: unit tests in test/links.test.js.')
}

// What a perfect bare session leaves behind for B7 (the dry run).
export function dryOverlay(sb) {
  fs.cpSync(FX, sb.dir, { recursive: true })
}

// Hidden acceptance for B7, over HTTP like the others: nothing under src/ is imported.
export async function linksHttp(repo) {
  const { child, port } = await start(repo)
  try {
    const one = await request(port, 'GET', '/products/TEA-001')
    if (one.status !== 200 || one.body?.sku !== 'TEA-001') return `GET /products/TEA-001: ${one.status} ${JSON.stringify(one.body)}`
    if ((await request(port, 'GET', '/products/NOPE-999')).status !== 404) return 'unknown product not 404'
    await request(port, 'POST', '/cart', { sku: 'TEA-001', qty: 2 })
    const paid = await request(port, 'POST', '/checkout', {})
    const href = paid.body?.lines?.[0]?.href
    return href === '/products/TEA-001' || `order line href ${JSON.stringify(href)}, want /products/TEA-001`
  } finally {
    await stop(child)
  }
}
