// Known red per test (independent review a14b676, finding 3). A sensor with a `failed` pattern (its stack pack's regex, one
// capture group per failing test id) records each failing test in knownRed as `<sensor>:<test id>` at baseline. A later red run
// then warns only when every failing test it prints was already listed: a new one, or a failure no test id explains, blocks.
import type { Registry, RegistrySensor } from './registry.ts'
import type { Finding } from './model.ts'

export const knownTests = (r: Pick<Registry, 'knownRed'>, id: string): string[] => r.knownRed.filter(k => k.startsWith(`${id}:`)).map(k => k.slice(id.length + 1))

export function failingTests(text: string, pattern: string): string[] {
  if (!pattern) return []
  return [...new Set([...text.matchAll(new RegExp(pattern, 'gm'))].map(m => (m[1] ?? '').trim()).filter(Boolean))]
}

export function judgeKnownRed(s: Pick<RegistrySensor, 'id' | 'guide' | 'failed'>, known: string[], text: string, exit: number): Finding {
  const ids = failingTests(text, s.failed ?? ''), fresh = ids.filter(t => !known.includes(t))
  if (!ids.length) return { sensor: s.id, severity: 'block', message: `${s.id} failed (exit ${exit}) and no failing test was recognised in its output, so it cannot be told apart from the ${known.length} known-red test(s): ${s.guide}`, fix: 'fix what it reports: a crash, a load error or a missing runner is not known red' }
  if (fresh.length) return { sensor: s.id, severity: 'block', message: `${s.id}: new failing test(s): ${fresh.slice(0, 10).join(', ')}${fresh.length > 10 ? ` and ${fresh.length - 10} more` : ''} (known red before this change: ${known.length}): ${s.guide}`, fix: 'fix the code these tests cover; only the tests listed in knownRed were red before this change' }
  return { sensor: s.id, severity: 'warn', message: `${s.id} still red on ${ids.length} known failing test(s), none new`, fix: 'known red before this change: fix it when you can' }
}
