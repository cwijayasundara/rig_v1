// A BRD of any size with a known answer key, for the chart eval: every rule carries a number no other rule has, so a rule that is
// dropped, merged away or loosened between the BRD and the intents is found by its number, not by a model's opinion.
const EPICS = ['Scope items', 'Labour positions', 'Parts', 'Free text', 'Order header', 'Billing', 'Movement reports', 'Time units']
const SHAPES = [
  (f, v) => `A ${f} note may hold at most ${v} characters.`,
  (f, v) => `The ${f} list shows at most ${v} rows per page.`,
  (f, v) => `A ${f} quantity above ${v} is refused with the message "limit ${v}".`,
  (f, v) => `An unused ${f} draft is deleted after ${v} minutes.`,
  (f, v) => `${f[0].toUpperCase()}${f.slice(1)} numbers start at ${v} and are never reused.`,
  (f, v) => `A ${f} export never holds more than ${v} lines.`,
]
const PER_FR = SHAPES.length
// rules: how many client rules. Prose, bullets and table rows take turns, as they do in a real BRD.
export function largePrd(rules = 180) {
  const key = { requirements: [], rules: [] }, body = []
  for (let i = 0, fr = 1; i < rules; fr++) {
    const epic = EPICS[(fr - 1) % EPICS.length], round = Math.floor((fr - 1) / EPICS.length) + 1, name = `${epic.toLowerCase()} ${round}`
    const quotes = SHAPES.slice(0, Math.min(PER_FR, rules - i)).map((s, j) => { const v = 1001 + i + j; return { quote: s(name, v), mustKeep: [`\\b${v}\\b`] } })
    i += quotes.length
    key.requirements.push(`FR-${fr}`); key.rules.push(...quotes)
    const text = quotes.map(q => q.quote), shape = fr % 3
    body.push(`### FR-${fr}: ${epic}, part ${round}`, '', ...(shape === 0 ? text.map(t => `- ${t}`) : shape === 1 ? [text.join(' ')] : ['| Rule |', '|---|', ...text.map(t => `| ${t} |`)]), '')
  }
  return { ...key, text: `---\nsprint: 1\nengineers: 4\n---\n# Workshop order BRD\n\n## Context\n\nService advisors keep repair orders in a spreadsheet today.\n\n## Functional requirements\n\n${body.join('\n')}` }
}
