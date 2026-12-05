# How the owner works: an assessment from the records

**Whose view this is:** Claude's (the assistant's) assessment, written from the records below. It is not feedback from a user, not a test score, and not a result from any outside tool. Each point links to the record it comes from. Anyone can check them.

**Sources:** the cloud session list for the account (19 sessions, 5 December 2026: docs/evidence/cloud-work-record-2026-12-05.md), the repository's history (docs/evidence/work-log-2026-11-20-to-12-05.md), and the messages in the LF Main and LF COO chats.

## What the records show

**Decisions and approvals**
- Approved changes are recorded with the decision. For example, the budgeting work went live on 4 December only after the owner's yes and a money review (commits 4fe61d8c, 7145b4e9).
- The owner asked for money-moving work to be reviewed before merge, and held the Money picture for a yes (commit d2a368b0). The rule held: that change is still waiting.
- The owner stopped a risky step in the terminal and asked for it to be checked first (the Paxel run, 4 December). The check showed what it would send, and the owner decided.

**Direction and course changes**
- The owner changed direction several times in a short period: the voice model choice, the budgets scope, the Money row, the Paxel upload. Each change was recorded and tested before it shipped.
- Several requests were corrected by the owner after the first answer (for example "merge" heard as "mute", and the report's claims checked against the records). The owner checked answers rather than accepting them.

**Building with several agents**
- The owner runs a team of named chats (LF Main, LF COO, LF Marketing, Flockmind sync, HQ sync). Their status is recorded and synced (HQ sync: 6 sessions updated on 5 December).
- Work moves through branches and reviews, not straight to the live app (for example the voice switch, commit 0f2e0802, and the budgets branch, merged 7145b4e9 after its fixes).

**Products built with AI help, recorded in the account**
- LifeFlow (the main product), including automatic pay and bills, Plan my week, the cheaper voice test, and budgeting.
- Smaller projects visible in the account: the chatbot wait-time tool, SocialBrain, a physics toy (Boing Bureau), a GTA 5 mod, GPU rental tests, a design-system extraction. Their results are only what each session last recorded.

## Gaps the records show

- **Credentials in chat.** Some sessions show keys or passwords being given in chat instead of through a secure form. The Paxel report flagged this too. The records don't show the values, and it's not known if they were rotated.
- **Unfinished diagnostics.** Some checks were started and not finished before the next change (for example the bank-connection investigation, which our records don't show as resolved).
- **Scope spread.** Many projects run at once. Some have no recorded result yet (the chatbot release waits for a go-ahead, the SocialBrain demo waits for a run).
- **Testing with real people is thin.** Most verification is by automated tests and by the owner's own use. The newest features have no outside users yet.

## What is not yet proven

- Whether the voice, budgeting and Money changes help real people.
- The real cost per voice call of the cheaper model.
- The owner's hours and prompt counts across all tools (the records don't carry them).
- Anything done in Cortex or other tools outside this account.

## Human evidence that exists (and where)

- The owner's decisions and approvals: the HQ decision cards and the LF Main chat.
- Student and test feedback that shaped the product: recorded in the repository's research and situations notes (docs/research/, docs/situations/).
- Real use of the app by the owner (his own sky, his own bank connection): not written up as a result yet.

If a human test result is added later, it should go in its own record with the date, who tested, and what they said, not in this assessment.
