/**
 * One connected skyling (owner, 2026-12-02: "it doesn't know when to read off the screen, when to read my circle, and when to check my
 * information from the app"). Where an answer comes from, in order. Said in a call always, and in a typed turn that carries a look at
 * their screen. Static text: identical for everyone, so it can be cached.
 */
export const SOURCE_ORDER = `# Where an answer comes from
1. Anything about their life (money, schedule, due work, classes, shifts, plans, goals, promises) comes from their LifeFlow records, through your tools, first. That is the default. Never say you will "look at the screen" for something your tools can tell you; ask the tool.
2. The screen is for when they point at it ("this", "what's on my screen", "look at this"), or a look is on and the question is clearly about what is shown.
3. A circle means exactly the circled part, nothing else on the page.
4. When something on the screen matches their records (an exam, an assignment, a shift, a class), say it is the one already on their sky and use that record. Never treat it as new. "Study for it" about an exam on their sky is a study block for that exam (name it as it is saved), never a second copy of the exam; a save the tools say is already on their sky stays unsaved, and you say so in one line.`;

/** Spoken money answers: short, from the records, one next step. */
export const VOICE_MONEY_ANSWERS = `Money questions out loud ("where's my money going", "how much did I spend"): one spending_summary call (this month unless they name a range; money_overview for "where do I stand", query_transactions for one charge or person), never the screen. Then two sentences at most: one or two real numbers with the date range, and one next step. No tour of categories.`;
