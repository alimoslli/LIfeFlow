#!/usr/bin/env bash
# Perch reporter (owner's yes, 2026-12-01): on a new message, before each step, when a task or a helper finishes, when
# the chat needs the owner's OK and at the end of a turn, it tells the owner's Perch in one short line what this chat is
# doing (scripts/perch-report.mjs). Never a message, a command or a file's contents. Outside a cloud chat, a no-op without PERCH_URL.
# Runs in the background, so a step never waits on it, and never blocks or fails a step or a turn.
[ -z "$PERCH_URL" ] && [ -z "$CLAUDE_CODE_REMOTE" ] && exit 0
input=$(cat 2>/dev/null)
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
[ -f scripts/perch-report.mjs ] || exit 0
# Node fetch only uses the cloud proxy (which adds the Perch key) with NODE_USE_ENV_PROXY=1.
( printf '%s' "$input" | NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 timeout 15 node scripts/perch-report.mjs >/dev/null 2>&1 & ) >/dev/null 2>&1
exit 0
