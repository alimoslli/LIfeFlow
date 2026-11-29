# LifeFlow Headquarters: product brief (draft, 2026-11-29)

Status: a draft for the owner's read. Nothing is built, deployed or sold. This brief sets the direction and what is still open.

## The idea
Headquarters is a way to run a company with AI agents, and it has to work for any business, not only LifeFlow. The owner opens one place mid-work, sees what is going on, approves what needs a yes, and gives the next instruction. The agents keep working between those visits, including while the owner sleeps. Each agent has a real role, a contract, a boss, and a shift.

## Decided by the owner (2026-11-29)
- **Phone first.** The owner opens HQ from his phone most of the time; the laptop is second.
- **Room first.** Home is the meeting room: one thing that needs him, the catch-up he can listen to, and the group chat, with a big Talk button.
- **Talk and listen.** He speaks instead of typing, and every message can be heard like a voice note.
- **Voice is the phone's own, free (owner, 2026-11-29).** A speaker button on each message reads it aloud with the device's built-in speech (Web Speech `speechSynthesis`, choosing the most natural voice the device has, e.g. the enhanced/Siri voices on iPhone); Talk uses the device's own dictation (`webkitSpeechRecognition`, with the keyboard's dictation as the fallback). No paid voice API (no ElevenLabs, no OpenAI voice) and no cost per minute. Every team message LOOKS like a voice message (play button, waveform, length, the short text under it), and play reads the text aloud with that voice while the waveform moves (owner, 2026-11-29). He chooses per device with one tap: Text (with a listen button) or Voice (with "Read it"); nothing ever auto-plays, so Bluetooth audio is never interrupted. It must sound human: natural voice, normal pace, and messages written per VOICE.md so they sound like a person when read aloud.
- **Smallest build that works (owner, 2026-11-29: "I didn't think it would take that long").** Reuse what already exists (hq_* tables, decision cards, check-ins, missions, the report and inbox APIs, the COO's scheduled rounds); the new work is the phone screens, the meeting-room feed built from those records, and the owner's replies reaching the team. A working version on a test branch first, live only on the owner's yes.
- **Agents talk like people.** The core problem HQ solves: agent-speak gets skipped and leaves him clueless. Every message, text or voice, reads like a real group chat. Rules in `VOICE.md`.
- **Team is a constellation (owner, 2026-11-29).** He is in the middle, joined to the COO; the 8 heads ring around them; each head's team are small unlabelled stars. Tap anyone for a short card in plain words (what they do, Talk, Message, their team with one line each). Titles: COO, CFO, Chief Design Officer (replaces "Chief Product Officer", which he didn't understand), CTO, Quality & Security, Chief AI Officer, CMO, Customer Feedback, Head of Research.
- **Built for ADHD and dyslexia.** Few words, one thing at a time, no walls of text.
- **The LifeFlow look.** Same sky, type, pixel icons and chat bar as the app; no green, no old HQ art.

## What the owner gets
- **One room**: a group conversation with the COO and the department heads, where the owner approves, asks, and decides.
- **A private line to any chat**: the owner can talk to one agent or head directly, with the same history.
- **Approvals as cards**: every real change (publish, spend, deploy, price, message out) waits as a card with what it is, why, the cost, the risk, and the way back.
- **Work that continues**: missions run on a schedule and on triggers, not only when the owner is online. Each piece shows its state, cost, and who holds it.
- **A roster tree**: who reports to whom, by title, with their contract and their shift.

## What it is built from (three layers)
1. **Company model**: roles, reporting lines, shifts, chats, missions, decision cards, spend caps, and the audit log. Generic. A business sets its own roles and titles.
2. **Agent runtime**: each agent is a role contract (what it may do, what it must ask first, its budget) running on a schedule or a trigger, with its own cloud workspace. It reports only through the company model.
3. **Connectors**: the bridge to a real business (its calendar, email, bank, store, video tools). Read-only by default. Every write is a card the owner approves.

## What exists today (LifeFlow repo)
- HQ tables and services (`hq_*`), agent check-ins, the decision cards, missions, live status, the COO's rounds, and the owner-only pages under `/admin/hq`.
- Agents as Claude chats with role files in `.claude/agents/`, reporting through `scripts/hq.ts`.
- Gaps: HQ is tied to LifeFlow's one owner and one data set, has no tenant separation, has no always-on runner beyond scheduled rounds, has no shift model that starts and stops work, and has no connectors beyond LifeFlow's own.

## What must be true before anyone else uses it
- **Tenant isolation**: each business's data is separate, enforced in the database, and tested.
- **Approvals enforced on the server**: an agent cannot publish, spend or send without a recorded yes, whatever its prompt says.
- **Spend caps per business and per agent**, with a stop that works.
- **Audit log** of every action and who approved it.
- **Connector rules**: read-only first; each write needs a card.
- **Legal and privacy review** before selling: data handling, AI disclosure, and any minors.

## Focus: LifeFlow only
No first outside business. For now Headquarters runs LifeFlow alone. A new business or idea is added from inside the app later, by the owner, not as a separate product.

## Hiring a new agent
When a new idea needs work that none of the existing agents or subagents already do, the owner says so in the room. The COO then proposes a new role (its title, its contract, its boss, its shift, its tools, its budget), and the owner approves it as a card, like any other change. Once approved, the new agent joins the roster tree, gets its own chat, and appears in the group room, like a new hire for that business. Work that an existing agent already covers goes to that agent, not to a new hire.

## Milestones (in order; each one is useful on its own; each needs the owner's yes)
1. **Separate Headquarters from LifeFlow's data**, with its own app and database. Nothing else yet.
2. **Foundations and the rulebook enforced**: spend caps, per-agent permissions, archive-not-delete, pause controls (one agent, a workflow, the whole company), the review gate, the consequence log. The rulebook (RULEBOOK.md) stops being a wish here.
3. **Autonomous runtime**: work keeps going on schedules and triggers while the owner is offline, and survives restarts without duplicating anything.
4. **Hiring a new agent** from inside the app (the approval card above), tested on one real LifeFlow idea.
5. **Small fixes that ship while the owner sleeps**: a bug is found, fixed on its own branch with a failing test first, reviewed by a second agent, and merged only through the gate (see "Getting fixes to main" below). Anything bigger waits for a card.
6. **Business senses, LifeFlow's own signals first**: app errors, waitlist movement, spend against caps, and what students report. Each signal wakes the right agent; the owner hears only what needs him.
7. **Organizational memory**: lessons and outcomes kept in one place, with source and status (verified, assumption, failed), so a new agent starts knowing them.
8. **Graduated autonomy per workflow**: the owner grants a level for one workflow, with limits and expiry.
9. **Later, only if the owner decides**: the simulation laboratory, more than one business, humans working alongside agents, and selling. These live in a separate vision note, not in this plan.

## Getting fixes to main (the answer to "can agents push to main?")
Agents never push to main directly. A fix reaches main only through this path:
- The fixing agent works on its own branch and writes the failing test first.
- An independent reviewer agent checks the change and the tests. The author can't approve its own work.
- A merge gate, not an agent, merges to main, and only when every check passes and the change is in the pre-approved class: a bug or small fix, under a set size, no database schema change, no change to money, sign-in, data or minors' rules. The owner already pre-approved small fixes and bugs (CLAUDE.md). Anything outside that class becomes a card.
- Deploy happens from main through the existing pipeline. If error rates rise after a deploy, the gate rolls it back automatically and tells the owner.
- Every merge is logged with who fixed it, who reviewed it, and what tests passed.

## Example: a bug found while the owner sleeps
A student reports a problem in the app. The report arrives as a scrubbed error (no private content). The customer-success agent groups it with similar reports and opens a mission. The engineering agent writes a failing test, fixes it on a branch, and the reviewer agent checks it. The gate merges and deploys it. The morning message says what broke, what was fixed, and that it's live. The owner hears after, not before, which is what he asked for. Anything that touches money, sign-in or minors stops at the card step.

## Open decisions for the owner
- The name, and whether Headquarters is a separate repository from LifeFlow now or after milestone 1.
- None for now. AI costs stay on the owner's own Claude usage, the same as Claude Code today; the brief will need a cost decision only if the product is ever sold.
