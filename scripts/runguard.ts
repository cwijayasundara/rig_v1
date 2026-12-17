// `sdlc.ts run -- "<command>"` is allowed unprompted so a subagent can record a test run, which let it run anything past the permission denies.
// Like a deny rule it reads only the command's text, so it is a guardrail: a script that does the same still passes (SECURITY.md).
const REFUSED: [RegExp, string][] = [
  [/(^|[\s;&|(`])(curl|wget)\s/, 'a network fetch'],
  [/\bgit\s+(push|clean|restore|stash\s+drop)\b|\bgit\s+reset\s[^;&|]*--hard\b|\bgit\s+checkout\s+--(\s|$)/, 'a git command that publishes or discards work'],
  [/\bgh\s+pr\s+merge\b|\bgh\s+api\b[^;&|]*merge/, 'a merge'],
  [/(^|[\s;&|(])(cat|head|tail|less|more|source|\.)\s+[^;&|]*\.env(\s|$|\.)|~\/\.(ssh|aws)\b|\$HOME\/\.(ssh|aws)\b/, 'a read of .env or a credentials folder'],
]

// The reason a command may not run through `run`, or null.
export function runRefusal(cmd: string): string | null {
  const hit = REFUSED.find(([re]) => re.test(cmd))
  return hit ? `refused: ${hit[1]} is a command the permission rules deny; \`run\` records test commands. A person runs this one.` : null
}
