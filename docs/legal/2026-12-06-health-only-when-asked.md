# Apple Health: sent to the model only when asked (2026-12-06)

Held for the owner's yes. Ship the stricter sentence below together with the code change on branch `claude/health-only-when-asked`; the current draft sentence must not go live without it.

## Current draft (branch `claude/privacy-health-lines`, privacy page section 3)

> Your Apple Health data is sent to OpenAI only when your skyling needs it to answer you: when you ask about your health, sleep, steps or exercise, or tell your skyling you are tired, stressed or overwhelmed and it looks at your health numbers to help. Then the measurements it needs for that answer (for example the last few days of steps, sleep, active energy, exercise, resting heart rate, weight, distance and mindful minutes) are sent to write the reply. They are not sent at any other time, such as in the background, in notifications or in the insights shown on your sky, and they are not used for advertising or marketing, not sold, and not used to train any model.

The "tired, stressed or overwhelmed" clause is no longer true after this change and must go.

## Stricter sentence to ship

> Your Apple Health data is sent to OpenAI only when you ask your skyling about your health, for example your sleep, steps, exercise, heart rate or weight. Then the measurements it needs for that answer (for example the last few days of steps, sleep, active energy, exercise, resting heart rate, weight, distance and mindful minutes) are sent to write the reply. Telling your skyling you are tired or stressed does not send them. They are not sent at any other time, such as in the background, in notifications, with a photo or file you share, or in the insights shown on your sky, and they are not used for advertising or marketing, not sold, and not used to train any model.

## What the code now guarantees

The only door from Apple Health data to the model is the `get_health_summary` tool. It runs only when the person's own message for that turn asks about health (`asksAboutHealth`, `src/server/jarvis/health-ask.ts:7`, run through `norm()`; words at line 4). Four places enforce it: the health tool group is added only on those words (`src/server/jarvis/tool-select.ts:68` and the final `want.delete("health")`, so skills such as wellbeing-check-in, a page, earlier turns and `load_tools` in history never add it); a photo or file loads every group except health (`tool-select.ts:69`); `load_tools` refuses the health group unless the message asks (`src/server/jarvis/tool-groups.ts:223-225`); and `get_health_summary` itself refuses to read when the message does not ask (`src/server/jarvis/tools/health.ts:17-18`), which also covers any path that reaches the tool without the group list. The wellbeing-check-in skill no longer lists the tool (`skills/wellbeing-check-in/SKILL.md`). Voice calls never had a health tool (`VOICE_TOOLS`, `src/server/jarvis/voice.ts:54`). Tests: `tests/unit/tool-groups.test.ts` ("health tools only when asked") and `tests/integration/health.test.ts`.
