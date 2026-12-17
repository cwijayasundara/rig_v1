#!/bin/bash
# Stop hook: after a turn that changed files, run the changed-code checks and send Claude back if they fail.
# Exit 0: stop is fine. Exit 2: stderr goes back to Claude. Three failed tries and it lets Claude stop, so an impossible check cannot hold a session.
# STOP_GATE=off skips it (the red phase of spec-first work); STOP_CHECK_CMD replaces the check (the spec uses it).
[ "$STOP_GATE" = "off" ] && exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0
state="$(git rev-parse --git-dir)/stop-gate"; mkdir -p "$state"

# Nothing changed since the last passing run (or nothing changed at all): the turn costs nothing.
hash=$( { git diff HEAD; git ls-files -o --exclude-standard -z | xargs -0 shasum 2>/dev/null; } | shasum | cut -d' ' -f1)
[ -z "$(git status --porcelain)" ] && exit 0
[ "$(cat "$state/passed" 2>/dev/null)" = "$hash" ] && exit 0

if bash -c "${STOP_CHECK_CMD:-npm run test:changed}" > "$state/log" 2>&1 < /dev/null; then
  echo "$hash" > "$state/passed"; rm -f "$state/tries"; exit 0
fi

echo try >> "$state/tries"
if [ "$(wc -l < "$state/tries")" -gt 3 ]; then
  rm -f "$state/tries"
  echo '{"systemMessage": "test:changed is still failing after three tries; stopping anyway. Re-run it before merging."}'
  exit 0
fi
echo "npm run test:changed failed:" >&2
tail -n 60 "$state/log" | tail -c 6000 >&2
echo "If a check is wrong or something is unreachable, do not work around it: say what is blocking you." >&2
echo "Checks failed"
exit 2
