# LifeFlow Headquarters: product brief (draft, 2026-11-29)

Status: a draft for the owner's read. Nothing is built, deployed or sold. This brief sets the direction and what is still open.

## The idea
Headquarters is a way to run a company with AI agents, and it has to work for any business, not only LifeFlow. The owner opens one place mid-work, sees what is going on, approves what needs a yes, and gives the next instruction. The agents keep working between those visits, including while the owner sleeps. Each agent has a real role, a contract, a boss, and a shift.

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

## Milestones (proposed, each needs the owner's yes)
1. Separate the HQ app from LifeFlow's data (its own app and database), still for LifeFlow only.
2. Hiring a new agent from inside the app (the approval card above), tested on one real LifeFlow idea.
3. An always-on runner: work continues on schedules and triggers with the owner offline, with spend caps.
4. One real connector beyond LifeFlow, read-only.
5. Only later, and only if the owner decides: adding another business, and any decision on selling.

## Open decisions for the owner
- The name, and whether Headquarters is a separate repository from LifeFlow now or after milestone 1.
- None for now. AI costs stay on the owner's own Claude usage, the same as Claude Code today; the brief will need a cost decision only if the product is ever sold.
