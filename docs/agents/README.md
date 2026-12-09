# Start here (for any AI agent or person picking up this work)

Everything needed to carry on LifeFlow's work lives in this repository, so any agent (Claude Code, Codex, Cursor, Gemini or a person) can pick it up. Nothing should live only inside one chat. Owner, 2026-12-09: "everything we work on, how we work, and everything about all agentic workflows ... pushed to my GitHub ... so that if I use a different AI agent, they can work on the same thing."

## Read in this order
1. `docs/CURRENT.md`: what is true now. It wins over anything older.
2. `CLAUDE.md`: the build rules for the app (named for Claude, but they apply to every agent).
3. `docs/PLAN.md`: the one plan, one section per area.
4. `docs/team.md` and `docs/playbook.md`: who does what, approvals, the definition of done, red lines.
5. `docs/vision.md` and `docs/plan-v2.md`: the product.
6. The area you are working on: `docs/adr/` (decisions), `docs/design/`, `docs/research/`, `docs/audits/`, `docs/store/`, `docs/hq/`, `docs/marketing/`.

## How the team works
- **Roles** (one file each, a plain system prompt any agent can use): `.claude/agents/*.md`. The COO orchestrates, reviews and merges; LF Main builds the app; LF App Store owns the iPhone app and the stores; the rest are specialists.
- **The chats** that run today and what each owns: `docs/agents/chats.md`.
- **Scheduled work** (what runs on a timer, and its exact prompt): `docs/agents/scheduled-tasks.md` and `docs/hq/round-prompts.md`.
- **Headquarters** (the owner's dashboard and the team's inbox): `docs/hq/`, script `scripts/hq.ts`.
- **Spending:** the "How we spend" section of `docs/CURRENT.md`.

## Skills and plugins
- **Skills the skyling uses inside the app:** `skills/<name>/SKILL.md` (with `evals.json`); `npm run skills` rebuilds the index.
- **Skills for the team (any agent can read them as plain instructions):** `.claude/skills/<name>/SKILL.md`: `ai-answers`, `direct-answers`, `search-pages`, `store-listing`, `neon`, `neon-postgres`.
- **Outside plugins** (listed in `.claude/settings.json`, pinned where marked):
  - `everything-claude-code`: the owner's fork at github.com/alimoslli/everything-claude-code.
  - `agent-skills`: github.com/addyosmani/agent-skills. The build lifecycle in `CLAUDE.md` ("How we build") comes from it.
  - `humanizer`: github.com/blader/humanizer at `a32f2440`. Writing rules for prose.
  - `impeccable`: github.com/pbakaus/impeccable at `2fc5e145`. Design checks.
  An agent that can't load Claude plugins reads those repositories' `SKILL.md` files directly.
- **Hooks** (`.claude/hooks/`): HQ check-ins, the live line and the Perch reporter. Other agents can ignore them; they only report status.

## The rule from now on
Every decision, design, prompt, plan and finished piece of work is committed here in the same push as the work. That includes concept pictures and videos once the repository is private (see `docs/CURRENT.md`). A scheduled task's prompt is copied into `docs/agents/scheduled-tasks.md` whenever it is created or changed. Secrets never go in the repo: keys live in Vercel and the cloud environment, by name only.
