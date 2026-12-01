# Any new open model, and whether Amazon's Ergo fits (2026-12-01)

The owner's ask (2026-12-01): "the way we are training and progress our ai model should and could be attached to any new
open source model that comes out so that we stay up to date with the smartest models while we dont have to worry about
creating our own models, but every model we use performs perfectly using all the training we add to it using LoRAs".
He sent Amazon's Ergo launch and asked if it is a better fit than the model we train on now (Qwen3.8-27B).

## What carries over to any new model

| Part | Carries over? |
|---|---|
| The made-up example chats (410 now) | Yes, as they are |
| The owner's grades (19) and his exam (39 questions) | Yes |
| The rules, reminders, situation cards and the checks in code | Yes |
| The scoring plans and the scripts | Yes, once the model is on the list (below) |
| The trained add-on (the LoRA) | **No.** It fits the exact model it was trained on. Each new base model is trained again on the same examples, which is now one run (about 45 minutes of training at the new speed on a 27B model). |

So "attach our training to any new model" means: keep the examples, grades, exam and rules as the real asset, and
re-run the same training on the new model. That is what was built today.

## What changed today (free work, no box)

- `scripts/gpu/own-model/base-models.sh`: one list of the open models we can build on, with where to download each,
  how to serve it, how many GPUs it needs, and whether our scripts can handle it. `BASE_MODEL=<name>` picks one.
- `train_night.sh` takes its model from that list instead of having Qwen written in. A model our one-GPU scripts cannot
  handle is refused at the start, before any setup, so a wrong pick costs about one minute of a box, not an hour.
- The dry run checks both (no model name written into the training night; the list loads; Ergo is refused for now).

Still tied to Qwen's layout, said plainly: the trainer's model loader (`train_big.py`) expects Qwen's picture-and-text
layout and layer names. A model with a different layout needs its own small loader, written and tried on a tiny copy in
the dry run before any paid box. That is a few hours of free work per new family of models, done when we pick one.

## How we check any new model (the same four steps every time)

1. **Read it** (free): license (commercial use, any limits), size, how many GPUs it needs, whether it does tool calls.
2. **Score it with our rules, no training** (cheap): the 20 old chats and the owner's exam, the same plan every model has
   taken. If it does not beat our trained 27B with rules (17 of 20, 30 of 39), stop here.
3. **Train it** on the same examples, only if step 2 is promising and the price is approved.
4. **Score it again** and compare on the same board.

## Ergo, step 1 (read)

From the launch coverage (2026-12-01, Amazon's own numbers mostly):

- 1.1 trillion parameters, a "mixture of experts": about 55 billion are used per word. One million words of memory.
- Built and tuned for coding agents; its headline scores are coding tests.
- Open weights on Hugging Face, free commercial license with Amazon's use policy; reported limit on resellers above $20
  million. Needs a proper read before we build on it.
- Also offered through Amazon Bedrock at about $1 per million words in and $3 per million out.

What that means for us:

| | Qwen3.8-27B (now) | Ergo |
|---|---|---|
| GPUs to serve it | 1 (H100, 120 credits an hour) | about 8 large ones (about 1,100 to 1,600 credits an hour on Higgsfield) |
| GPUs to train our add-on | 1 | 8 or more, with a multi-GPU trainer we do not have |
| One scoring run (about 30 minutes) | about 60 credits | about 600 to 800 credits, plus about 2 TB to download first |
| What it is built for | general chat and tools | coding agents |
| Cost to answer real people later | low | many times higher per message |

**Verdict: not a better fit for training now.** It is far too big for our budget (we have about 33 credits and no more
coming), it is built for writing code rather than short, warm, careful answers, and every answer would cost much more to
run. The smartest model on coding tests is not the best skyling; our own exam decides that.

**If we want to know anyway, the cheap way:** step 2 through Amazon Bedrock with our rules, no training: the 20 old
chats and the 39-question exam are about 60 conversations, roughly 1 to 2 million words in total, so about $2 to $5. It
needs an AWS account key added to the environment (never pasted in chat) and the owner's yes on a paid AI run. Not
started.

What to watch for instead: smaller versions of new open models (20 to 40 billion parameters, one GPU) with tool calling.
Each one goes on the list and takes step 2 first.
