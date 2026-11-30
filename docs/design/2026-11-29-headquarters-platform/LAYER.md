# The layer between the owner and his agents (owner, 2026-11-30)

The owner's words: "I want us to build a layer between me and my agents, anything I said is reworded to be perfectly prompted the way Claude Code and the model I'm talking to would act." "Make sure the layer is not just rewording and fixing grammar or typos. It should be using AI engineer, software engineer, prompt engineer skills to reprompt my words, my idea ... like I would say this prompt to a software engineer and the software engineer actually writes it down." "The replies can't be automatic, I need an actual reply, maybe Claude has a question." "When I use Claude Code and I send you a prompt, you send a lot of stuff until you finish. A lot of that in the middle is important, some is fluff ... I would want notifications of important stuff as messages from the agent ... not wait until the final output to judge. Maybe later I can trust you enough to tell you one prompt and wait for the output."

The problem it solves: he either skims a wall of agent output and misses what mattered, or waits for the end and judges too late. The layer makes his rough words a professional brief, and makes the agent's work reach him as a few messages that matter.

## What "done" means

### 1. His words become a professional brief, written by the agent that will do the work
- His bubble stays exactly as he said it. Nothing rewrites it on the way in, and no extra AI is called by HQ (no cost outside the agent's own turn).
- Every owner message an agent reads from its inbox arrives with the protocol below. The agent's FIRST act is to write the brief the way a senior engineer or prompt engineer would write the ticket for itself, using the code and past decisions it can read:
  - **Goal**: what he wants and why it matters.
  - **Context**: what exists, what was tried, which of his rules apply.
  - **Done means**: how both will know it is finished (checks, a picture if it can be seen).
  - **Limits**: what not to touch; what needs his yes first.
  - **Open questions**: anything unclear, asked before work starts.
- It posts back a real reply (kind `understood`): two or three plain lines of what it understood, per VOICE.md, with the full brief attached. The room shows the short lines; a small "Sent as" link opens the brief. If it has open questions, it posts them as `question` and does not start until answered.

### 2. While it works, only what matters reaches him
Every message an agent posts carries one level:
- **`question`** (needs you): a question or a choice only he can make. Counts in "Needs you", stands out in the room, the work waits. Answering is replying to it (his reply to a question clears it).
- **`heads_up`** (worth knowing): a decision it made that he might disagree with, a surprise that changes the plan, a risk or a cost. A normal message, marked.
- **`understood`**: the reply to his message with the brief attached (above).
- **`done`**: what was done and how it was checked, with a picture id when it is something he can see.
- Noise (commands, file names, test output) is never posted. The desk's live line is the only trace of routine progress.

The voice check still applies to every level (VOICE.md). The brief itself is exempt from the voice check's length and format rules (it is a document, shown only behind "Sent as"), but is scrubbed like every HQ text and capped (4,000 characters).

### 3. Trust per head
Each head has a setting the owner changes on their sheet, default `everything`:
- `everything`: understood, questions, heads-ups, done.
- `quiet`: questions and done only (heads-ups are saved but not shown in the room; they stay in that head's sheet).
The agent is told the setting with its inbox so it knows how much to say; HQ enforces what is shown.

## Out of scope here
The model switch per head, the cheaper routine passes, push notifications for questions (the room and "Needs you" first), standing yeses, tap-the-app, rules.

## Edge cases
- A `question` from a paused head is refused like any other write (423).
- A shared key with no head cannot post any level (step 5 rule).
- A question already answered is not counted; a question is answered by an owner reply to it, or cleared by the agent with a later `done`/message that replies to it.
- A held (voice-check) question never counts in "Needs you".
- Old messages (no level) show as before.
