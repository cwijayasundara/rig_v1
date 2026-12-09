// What the sessions did, read from `claude -p --output-format stream-json --verbose` transcripts: cost, turns, permission
// denials, errors, and every skill and agent the model invoked.
import fs from 'node:fs'

// A gap this long between two events of one session, with no tool call running, is the machine asleep, not the model working: no response
// takes minutes. A gap inside a tool call is the tool working (a foreground sub-agent streams nothing to its parent for many minutes).
export const SLEEP_GAP_MS = 5 * 60_000
// Blended USD per token (input, cache and output together), read off the 2026-10-30 `rules` run's completed sessions. Used only to price
// a session that was killed before it printed a result; the figure is an estimate and the session is marked `estimated`.
const USD_PER_TOKEN = { haiku: 5e-8, sonnet: 9e-7, opus: 1.7e-6 }
const rateOf = model => USD_PER_TOKEN[Object.keys(USD_PER_TOKEN).find(k => String(model).includes(k))] ?? USD_PER_TOKEN.opus

// inputTokens counts every input token, cached or not; the two cache counts say how much of it was read from or written to the cache.
const TOKENS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens']
const zero = () => ({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0 })
const sumOf = (list, key) => list.reduce((n, v) => n + (v[key] ?? 0), 0)
const addTokens = (into, from) => { for (const k of TOKENS) into[k] += from[k] ?? 0 }
const fromUsage = u => ({
  inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), outputTokens: u.output_tokens ?? 0,
  cacheReadTokens: u.cache_read_input_tokens ?? 0, cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
})
const fromModelUsage = v => ({
  inputTokens: (v.inputTokens ?? 0) + (v.cacheReadInputTokens ?? 0) + (v.cacheCreationInputTokens ?? 0), outputTokens: v.outputTokens ?? 0,
  cacheReadTokens: v.cacheReadInputTokens ?? 0, cacheWriteTokens: v.cacheCreationInputTokens ?? 0, costUsd: v.costUSD ?? 0,
})

export function readSession(file) {
  const s = { file, costUsd: 0, turns: 0, ms: 0, isError: true, denials: [], skills: [], agents: [], ended: false, resultText: '', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, models: {}, maxGapMs: 0, slept: false, estimated: false }
  if (!fs.existsSync(file)) return s
  const partial = new Map() // message id -> {model, in, out}: a streamed message repeats its usage, the last one counts
  let prevTs = null
  const running = new Set() // tool_use ids with no tool_result yet
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue
    let ev
    try { ev = JSON.parse(line) } catch { continue }
    const ts = Date.parse(ev.timestamp ?? '')
    if (Number.isFinite(ts)) { if (prevTs !== null && !running.size) s.maxGapMs = Math.max(s.maxGapMs, ts - prevTs); prevTs = ts }
    for (const c of Array.isArray(ev.message?.content) ? ev.message.content : []) {
      if (ev.type === 'assistant' && c.type === 'tool_use' && c.id) running.add(c.id)
      if (ev.type === 'user' && c.type === 'tool_result') running.delete(c.tool_use_id)
    }
    if (ev.type === 'assistant' && ev.message?.id && ev.message.usage) {
      partial.set(ev.message.id, { model: ev.message.model ?? '', ...fromUsage(ev.message.usage) })
    }
    if (ev.type === 'assistant' && (ev.message?.content ?? []).some(c => c.type === 'text' && /computer went to sleep/i.test(c.text ?? ''))) s.slept = true
    if (ev.type === 'assistant') {
      for (const c of ev.message?.content ?? []) {
        if (c.type !== 'tool_use') continue
        if (c.name === 'Skill') s.skills.push(String(c.input?.skill ?? c.input?.command ?? ''))
        if (c.name === 'Agent' || c.name === 'Task') s.agents.push(String(c.input?.subagent_type ?? 'general-purpose'))
      }
    }
    if (ev.type === 'result') {
      s.ended = true
      s.costUsd = ev.total_cost_usd ?? 0
      s.turns = ev.num_turns ?? 0
      s.ms = ev.duration_ms ?? 0
      s.isError = Boolean(ev.is_error)
      s.resultText = String(ev.result ?? '')
      s.denials = ev.permission_denials ?? []
      // modelUsage covers every model the session used, subagents included; usage alone is the main thread's.
      const mu = ev.modelUsage && typeof ev.modelUsage === 'object' ? ev.modelUsage : null
      if (mu) {
        s.models = Object.fromEntries(Object.entries(mu).map(([m, v]) => [m, fromModelUsage(v)]))
        for (const k of TOKENS) s[k] = sumOf(Object.values(s.models), k)
      } else Object.assign(s, fromUsage(ev.usage ?? {}))
      s.running = { costUsd: s.costUsd, models: s.models }
    }
  }
  if (s.maxGapMs > SLEEP_GAP_MS) s.slept = true
  // No result event: the session was killed or crashed. Its tokens are in the stream; price them at the blended rate.
  if (!s.ended && partial.size) {
    for (const p of partial.values()) {
      const m = (s.models[p.model] ??= zero())
      addTokens(m, p)
      m.costUsd = Number((m.costUsd + (p.inputTokens + p.outputTokens) * rateOf(p.model)).toFixed(6))
    }
    for (const k of TOKENS) s[k] = sumOf(Object.values(s.models), k)
    s.costUsd = Number(Object.values(s.models).reduce((n, v) => n + v.costUsd, 0).toFixed(6))
    s.estimated = true
  }
  return s
}

// `claude -p --continue` resumes the previous conversation, and its result event reports that conversation's running cost and
// per-model usage, not what this call added. Take the previous session's running figures off, so summing sessions counts each
// dollar and token once. A figure below the previous one means the conversation restarted: count it whole.
export function sinceSession(s, prev) {
  const before = prev?.running
  if (!s.running || !before || s.costUsd < before.costUsd) return s
  const perModel = Object.keys(s.models).length > 0
  const models = Object.fromEntries(Object.entries(s.models).map(([m, v]) => {
    const p = before.models[m] ?? zero()
    return [m, { ...Object.fromEntries(TOKENS.map(k => [k, Math.max(0, v[k] - p[k])])), costUsd: Number(Math.max(0, v.costUsd - p.costUsd).toFixed(6)) }]
  }))
  return {
    ...s, models,
    costUsd: s.costUsd - before.costUsd,
    ...(perModel && Object.fromEntries(TOKENS.map(k => [k, sumOf(Object.values(models), k)]))),
  }
}

export const totals = sessions => ({
  costUsd: sessions.reduce((n, s) => n + s.costUsd, 0),
  turns: sessions.reduce((n, s) => n + s.turns, 0),
  ms: sessions.reduce((n, s) => n + s.ms, 0),
  ...Object.fromEntries(TOKENS.map(k => [k, sumOf(sessions, k)])),
  models: sessions.reduce((acc, s) => {
    for (const [m, v] of Object.entries(s.models ?? {})) {
      const a = (acc[m] ??= zero())
      addTokens(a, v); a.costUsd = Number((a.costUsd + v.costUsd).toFixed(6))
    }
    return acc
  }, {}),
  denials: sessions.flatMap(s => s.denials),
})
