# LifeFlow Headquarters: first pictures (2026-11-29)

Pictures only. Nothing is built, deployed or merged. All people, numbers and messages are made-up sample data and carry a "sample data" label. Skylings and icons are drawn from the app's own art (`src/components/day-clock/companion.ts`, `src/components/pixel/art.ts`), in the moonlit Day Sky look. Redraw with `npx tsx docs/design/2026-11-29-headquarters-platform/build.mts` (sources in `html/`). One calm look, one gold "needs you" colour.

## What the owner decides from each picture
- `home-laptop.png`, `home-phone.png`: Is this the right front door: the one "Needs you" card first, then the team's live state, training and latest videos, with nothing else?
- `agent-laptop.png`: Is this the right page per employee: contract, goals, tasks, your shift calendar, and Start / End shift in your hands?
- `group-chat-laptop.png`, `group-chat-phone.png`: Do you want one company chat where agents report to the COO, you can post requests and reply to any message?
- `work-laptop.png`: Is a four-column board (Next, Working now, Waiting for you, Done today) with See / Pause / Stop and the credits per piece the right way to watch and control work?
- `training-laptop.png`: Are progress, loss, measured speed, credits against your cap and one big Stop the right amount to see about a training run?
- `videos-phone.png`: Is a gallery with status (draft, rendering, ready, approved), credits, play and Approve the right way to review marketing videos?

## Open questions the pictures raise
1. Chat: do you post to everyone, or only reply? The pictures show both; posting goes to the COO, who routes it.
2. Should agents ever message you directly, or only through the COO's reports? Pictures show reports addressed to the COO, with "needs your yes" items surfacing in the chat and on Home.
3. Does "End shift" stop at once, or after the current task? The picture says "lets the current task finish".
4. Shift calendar: does the owner set the hours, and does an agent without a shift really stay idle (today rounds follow `ROUND_SCHEDULE`)?
5. Credits: one unit for every cost (training, video, AI calls) and one monthly cap, or separate caps? Pictures use "credits" everywhere; the real unit and conversion are not decided.
6. Pause vs Stop: pause needs real resume support from each worker; unknown which can.
7. Is this a separate app with its own sign-in (owner-only, two-step), as the brief says, rather than the current `/admin`?

## Data each picture needs, and whether it exists
- Team state, missions, "needs you": exists in HQ (`hq_chats`, `hq_missions`, decision cards, `employeeState()`). Per-person live line exists; "on shift" with owner-set hours does not (rounds are fixed).
- Contract and goals per agent: contracts live in `.claude/agents/*.md`; goals are not stored. New.
- Shift calendar and Start / End shift: not built; needs a table and a way to act on running chats.
- Group chat: HQ has check-ins and a mission inbox, not a chat feed. "Report to" is the COO today; the message kinds (status, question, finished) map to reports and decision cards. Posting into chats is new, and an agent only sees a message when it next checks in.
- Work board and per-piece cost: missions exist; cost per mission and Pause / Stop do not (AI spend is in `ai_usage` for the app, not for the team's chats).
- Training: step, loss and speed need the training job to report to HQ; credits against a cap need the GPU provider's billing. Not built; the AI lab plan (ADR 0023) says learned models start from made-up data, which the picture says.
- Videos: status, cost and play need the render pipeline to report to HQ; files would be stored like decision-card pictures (`hq_files`, 2 MB cap), which a video exceeds. Storage is open.
