# ADR 0037: The skyling sees your screen

Status: accepted (owner's yes, 2026-12-02). Builds steps 1 and 2 of `docs/desktop/SPEC.md` "Sees your screen". Pointing on the screen and
the per-skyling arrivals (steps 3 and 4) come in a separate round; `look.cjs` and `look-overlay.tsx` leave the hooks (a stage and an overlay page).

## What it is

Ask the skyling and it looks at the screen once, for that one question. It never looks unasked.

- **Mac app:** ⌥ Z (a global shortcut: no Input Monitoring) or pressing and holding the skyling calls it. One picture of the screen under the
  pointer is taken, the live voice call starts with it, a thin edge glow and one small note show, and a person can circle a part with the cloud
  lasso to put what is on it on their sky.
- **Laptop browser:** "Look at my screen" in the chat's composer. The browser's own picker asks which screen, window or tab, every time; one frame is
  taken and the share stops at once.
- **Phone:** a phone cannot share its screen, so the same moment runs on an attached screenshot, circled with a finger.

## Decisions

- **The live call takes the picture itself.** OpenAI's API schema (`RealtimeConversationItem`, a user `message` whose content may be `input_text`,
  `input_audio` or `input_image`, with `image_url` a base64 data URL, PNG or JPEG) accepts an image in a Realtime conversation, checked in the
  published OpenAPI spec on 2026-12-02. The Mac app sends the downscaled JPEG as one `conversation.item.create` when the call opens, then the spoken
  question answers about it. The fallback (the picture and the transcribed question through the chat turn) is also built: it is what the browser
  and phone paths use (`/api/jarvis/chat` takes `screen`).
- **What is sent:** only the circled area (everything outside the loop painted white on the device) or the whole picture of the display under the
  pointer, long side at most 1280, JPEG quality 0.8. Held in memory (the shell's `shot`, a canvas, a request body); never a file, a table, a log, a
  usage row or an error report. The chat keeps the words and the line "(looked at your screen)". The request carries `store: false` and a cap.
- **Always coach mode.** A turn or a call that carries a picture adds `SCREEN_COACH` (lib/integrity.ts), set by the server, whatever is said: the
  picture might be an exam. Money pages answer in words only; nothing money-shaped is saved from a look.
- **The gate.** A look is `reserveAi` with the feature `screen` (20 a day while testing, `TESTING_LIMITS.looksPerDay`; none per person after launch,
  dollars guard it). A spoken look leaves one numbers-only `ai_usage` row (feature `screen`, door `screen`); a chat look's turn is door `screen`; a
  circled part is read by the schedule reader, a `document` row with door `screen`. A screen turn is never a "low" turn (never the small model).
- **Put them on your sky.** The kept rows go through `setUpSchedule` (never twice, never a guessed class, no pay). A due date is an assignment when
  its course is shown and is one the person has, otherwise a to-do. Undo removes exactly what the save added (ids found by comparing the person's
  rows before and after; only rows made in the last hour; a ticked to-do stays).
- **One overlay per look.** A transparent, click-through, never-focused window over the display that exists only while a look is open
  (`createLookWindow`), out of the screen's own picture (`setContentProtection`, also on the skyling and the box). One note or one card at a time; the
  card sits beside the circled area (`placeCard`), never over it, and goes away by itself when untouched. Nothing runs when it is not called: no
  capture, no timers, no loop. All of it is one pure state machine (`look-state.cjs`).

## Not here

Pointing and drawing on the screen, the per-skyling arrivals, circling to ask a question about only a part (the circle reads for the sky),
connecting the dots out loud, a Windows or Linux build.
