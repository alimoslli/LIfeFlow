# Our own brain: what only LifeFlow can do (owner, 2026-12-02)

The owner: "LifeFlow, as we have it right now, is just an OpenAI API and can be done by anyone ... exclusive things are only
what our app does and what our code does." Earlier the same day he asked whether planning should run on an optimization
solver, MILP or constraint programming.

## The honest picture

A language model is rented by everyone. Whoever has the better model this month wins a chatbot race we can't win. What a
copycat can't rent is:

1. **The person's life, connected and kept up to date**: classes, shifts, deadlines, bank, mail, health, on one timeline.
2. **An engine that decides**: our code places, trades off and checks, with sources. The model only words what the engine
   decided (ADR 0023).
3. **Learning that belongs to the person**: their routines, how long their work really takes, when they actually study,
   what helps them. It is learned from their own records, kept in their rows, and shown to them in "What Dev knows".
4. **A test bed nobody else has**: the situation library of made-up student lives, the noticing grader and the Jarvis eval.
   It proves the engine is right before a real person sees it.

So the subscription is for the engine and the learning, not the chat. The skyling is the friendly face on top.

## The plan, in order

### 1. The week solver (the engine's heart)
- One planning module (`services/planner/`) that takes the whole week and every piece of work, and lays out work sessions
  that follow every rule:
  - **The person's own fixed time:** classes, shifts, travel, rest after a night shift, and sleep.
  - **The work:** deadlines and exam dates, how long each piece needs, a minimum and maximum session length, and the
    gap between sessions on the same thing.
  - **What they prefer:** their study hours and the days they keep free.
- Built on a real solver:
  - **HiGHS** (MILP, MIT licence, runs inside our Node functions as WebAssembly), or
  - **OR-Tools CP-SAT** (constraint programming, Apache-2.0) as a small Python function on Vercel.
  - Pick by a timed trial: a 15-item week must solve in under 1 second on a cold function.
- When the week can't fit, it says which rule has to give ("Everything fits if the Thursday shift moves, or the lab report
  starts Monday"). That is "solve, don't just warn" from the vision.
- First surface: "Plan my week", one tap from the Sunday look and the skyling. It always shows the plan for a yes, never books
  on its own (owner: autonomy by request), and every block comes with Undo.
- Done means:
  - It beats today's first-free-slot rules on the situation library. On every student week it fits at least as much work,
    with fewer late starts and no clashes.
  - It is tested on tight weeks, impossible weeks and night-shift weeks.

### 2. Personal models (the learning)
Each one is ADR 0023's "learned model". Each starts from the simulator, adjusts only from the person's own records and ships
only at its targets:
- **How long their work really takes**, per course and kind, from finished work and focus sessions. The solver then plans
  real lengths, not guesses.
- **When they actually do the work**, from ticks and sessions. That replaces a typed "study time".
- **Shifts that run long**, from real clock-outs (the Sunday suggestion is the first piece).
- **Pay**, still never predicted for hourly work until vision section 4's tests pass.

### 3. The exam and the proof
- Every engine change is graded on the situation library before it ships.
- The noticing grader gains a planning score: placed, late starts, clashes, and "said which rule gives".

### 4. Our own model, later (ADR 0023 level 2)
- Only after the 10-student test.
- A small open model fine-tuned on our own made-up situations (never real user data without opt-in) to word the engine's
  answers in the skyling's voice, cheaper than renting.
- It is a cost and voice win. The moat is still steps 1 to 3.

## What the person feels
"It planned my whole week around my shifts and told me the one thing that doesn't fit." No chatbot does that, because it
needs their real week, an engine and memory of how they really work.

## Needs the owner
- A yes to build step 1, behind a switch, with "Plan my week" shown as a picture first.
- The solver pick is ours to make by the timed trial (both are free).
