# LifeFlow right now

One page for anyone who needs to know where things stand: Ali, his Chief of Staff (Claude Duet) and every chat on the team. The COO keeps it current. Last updated: 2026-12-01, 6:30 PM Pacific.

## Who does what
- **Ali** is the owner and CEO. Real changes need his yes: a new feature, a change to how something works or looks, removing something, pricing, spending, publishing, deleting. Small fixes and bugs are approved in advance.
- **Chief of Staff: Claude Duet.** On Ali's phone, comes to him first. Reads this page and `docs/PLAN.md` to know what is happening. It prepares, reminds and asks; it does not merge to `main`, deploy, publish or spend.
- **COO: the "LF COO" chat in Claude Code.** Runs the team, checks the work, and is the only one that puts things live. Everything for Ali goes through the COO or the Chief of Staff, never from a department straight to him.
- **Chats Ali talks to for live work** (in the Claude app, where answers are instant):
  - LF COO: anything, or when he doesn't know who to ask.
  - LF Main: building the app.
  - LF Marketing: videos and posts.
  - GPU rent work: training his own model.
- **Headquarters** (`lifeflowweb.com/hq`, his login only) is for looking, not for live work: what needs him, what's moving, who is on what, spend, people, app health.

## How we work (owner, 2026-11-30)
- Build and talk in the Claude app. Review and manage in Headquarters.
- A chat that needs another chat messages it directly and tells the COO.
- Work on your own branch. Only the COO puts a checked change on `main`. Never force a push.
- Plain words to Ali: short, no jargon, what was checked and what wasn't, and the one thing needed from him.

## Live today
- Headquarters has two pages, Home and Team, with a swipe between them. The Home was refocused (Ali's yes, Dec 1: "what they completed and what's next"): the sky headline, what needs him, then one card per department with Done, Now and Next and an Open chat button, then replies, the four numbers, this week's goal, what went live, the team faces and Duet's notes. The meeting room now shows only hand-offs, blockers, disagreements and wins between heads (who to whom), plus what is said to him. Built on `claude/hq-refocus`, not merged yet.
- Writing to someone in Headquarters wakes their chat, which answers within a minute or two (needs the new wake task text, Dec 1).
- The message box is always open; Ali dictates with his keyboard's microphone. The Talk button is gone.
- HQ's own quick-answer helper is retired (Dec 1). Claude Duet is the Chief of Staff.
- Spend reads "Not measured" until the AI prices are set on the server.
- hq.lifeflowweb.com with a Face ID sign-in is built and on the live site, off until Ali adds the address in Vercel (docs/hq/own-address.md).
- The CFO is hired (reads only): first report on 2026-11-30.

## Waiting on Ali
1. Paste the new wake task text and switch it to Sonnet, then send a test message.
2. Turn on hq.lifeflowweb.com in Vercel (docs/hq/own-address.md).
3. Big or small desks on the Team page.
3. The CFO's ask: set the AI prices so cost is a real number. It also makes the $10 a day limit count on test days.
4. Clean-up: archive three old LifeFlow chats and remove seven finished or switched-off scheduled tasks.
5. Whether to delete the five published game pages from the archived side projects.

## Not merged, waiting for review
- `claude/fix-hq-marketing-save`: a fix to one Headquarters screen test, pushed 2026-11-30. The COO reviews it before it goes anywhere.
- `claude/fix-docs-build`: makes the type check skip `docs/`. Waiting on Ali's yes.
- Three held Headquarters features (standing yeses, tap the app to give work, say it once and it's a rule). Parked until Ali asks.

## Next
- This week: the waitlist page and invites, in small steps.
- Write down how every chat should talk to Ali, in the instructions all chats read.

## Rules for whoever edits this page
Only what is true and checked. Dates on anything that will age. No user's personal details, no keys, no prices that aren't set. Keep it to one screen of reading.
