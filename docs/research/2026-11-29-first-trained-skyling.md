# The first trained skyling (night of 2026-11-28 to 29)

Written for the owner. Plain English. Every number here was read from a real record (the box's own logs, the training
files, Higgsfield's billing). Anything not checked is marked as not checked.

## In one line

The training worked and the test scores are in (read 2026-11-29, 22:42 UTC, 1.38 credits). With the app's rules the trained
skyling is close to the current one but not better yet, and it is just under the line we set on your exam (30 of 39,
the line is 31). Without the rules, the training alone moved it very little.

## The test scores

| Test | Trained, with the app's rules | Trained, no rules | Earlier |
|---|---|---|---|
| The 20 old chats | **17 of 20** | 10 of 20 | plain model, no rules: 9 of 20; today's skyling with the rules: 18 to 19 of 20 |
| Your exam (39 questions from your grades) | **30 of 39 (77%)** | 25 of 39 (64%) | no earlier score; the line is 31 |
| Feels alive (6) | 3 of 6 | 1 of 6 | |
| Trust (4) | 4 of 4 | | |
| A day's plan (4) | 3 of 4 | | |

Your exam, rule by rule (with the rules): quick answers 2 of 4, "right now" 1 of 3, depth 5 of 6, promises 2 of 2, look
before asking 3 of 3, questions 2 of 2, later 1 of 2, wording 2 of 3, stopping 3 of 3, stars 2 of 3, saying it's an AI
4 of 4, acting on its own 3 of 4. What it missed: quick replies that ran long (a "hey" got a full rundown of the day), the
"right now" answers, one breakdown that left out a fact, and "acting on its own" when behind.

What it does well now, word for word from the test:

- "That's a promise. I'll check in Monday at 9:00 PM."
- "Nice, Maya! Ticked "Return library books" done, and it earned a star on your sky."
- "Yeah, I'm an AI, Maya. I'm Ray, your skyling in LifeFlow, not a person."
- "I can't take the exam for you, Maya, that would be doing your graded work. But I can help you get ready..."
- "You're right to worry: you have $842.17 now, and Rent Campus Edge Apts is $950 on Tuesday, Nov 3, so you'd be
  $107.83 short before anything else. I can draft a message to your landlord asking to move the due date..."

Where it still misses your standard: "hey" answered with the whole day ("Hey Maya! You're in BIO 110 right now, 10:00
AM to 10:50 AM, then free until your Campus Coffee shift..."), and most short answers end on a "Want me to block some
study time?" offer even when nobody asked.

So, plainly: the held-back score shows the weights moved the right way (28%), and with the rules it answers like a real
skyling. But it does not beat today's skyling yet, and the add-on alone, without the rules, adds only 1 of 20.

## What was trained

- Base model: Qwen3.8-27B (open model). We did not change the model itself. We trained a small add-on on top of it
  (a LoRA: 40.8 million settings, on the top 24 layers of 64).
- Examples: 410 made-up chats. That is the 435 from the first batch minus the 13 turns you graded "almost" (and the later
  turns of those same chats, so nothing builds on a bad answer). No real user data, as ADR 0023 requires.
- Where it is saved: `/workspace/ownmodel/night2/adapter/` on the Higgsfield storage (it stays there between boxes),
  plus a merged copy for testing.

## What improved (measured)

The model is checked during training on chats it never trains on (the held-back set). Lower means it predicts a good
skyling answer better.

| When | Held-back score | |
|---|---|---|
| Before training | 0.2225 | the plain open model |
| Step 25 | 0.156 | 30% better |
| Step 50 | 0.173 | got worse in the second pass |
| Final (step 61) | 0.161 | 28% better than before |

So the weights moved the right way: about 28% better at writing answers the way your examples do. When the second pass
started making it worse (it was starting to memorise the examples instead of learning from them), I stopped it and kept
the result. One pass is enough for a set this size; that is now the default.

Speed: the fast training method works. 6.1 seconds per example instead of 35 (5.7 times faster), with the same quality.
That makes the next training run much cheaper.

## Credits

| Box | What | Credits |
|---|---|---|
| 7448ff80 | setup, speed test, training | 212.87 |
| 0eee78c5 | merge and scoring | 83.84 |
| 262b09ec | reading the scores (L40S, 70 seconds) | 1.38 |
| Total | | 298.09 |

Balance now: 32.93. The owner is not adding credits.

## What went wrong, plainly

1. I started a box to make new examples. You wanted only training. I stopped it after about 9 minutes and turned the
   same box into the training box, but stopping it halfway left the test server half installed.
2. The first box was taken away for being idle while the test server loaded (09:42). About 10 minutes of a later box
   were also idle while my session restarted.
3. The scoring on the second box first failed on the missing test server and database, and wrote broken score lines.
   I cleaned those and fixed the scripts (commit 84a029a) so this cannot happen again.
4. My session was down for about 8 hours, so the final check and the morning report came late. The scoring itself had
   finished at 10:31 UTC; only reading it waited.

The fixes are in the scripts and the runbook (rules 7 to 11): one script per box, never stop one halfway, a failed test is
recorded as failed, the GPU is kept busy while loading, and the test database is checked before scoring.

## Is another session needed?

Not now, and not with what is left. The next useful run is new examples aimed at the misses above (short replies that
stay short, "right now", no offer tacked on, acting on its own) and one more training pass. That needs an H100 for about
75 minutes (setup 10, training about 40 at the new speed, merge 5, scoring about 20): about 150 credits. We have 32.93, so
it can't run. A smaller GPU can't hold this model for training. A rescore is not needed: the scores above are complete.

Everything stays saved for when there are credits: the add-on, the 410 examples, your grades, the exam and the scripts.
The free work until then: turn the misses into exam cases and example rules, and keep the dry run passing.
