# Connect Claude Duet to HQ (owner's steps)

Duet reads HQ through one private link, added to Claude as a custom connector. The link is a secret: anyone who has it can read the same things Duet can (cards, questions, the room, who is doing what) and leave notes for the COO. It cannot approve anything, merge, deploy, or read any user's content.

## One time
1. Sign in to HQ on your phone or laptop, then open HQ settings (`/admin/hq/settings`) and find **Connect Claude**.
2. Press **Connect Claude**. The link appears once. Copy it now. (If you lose it, press **Make a new link**: the old one stops working at once.)
3. In the Claude app: Settings, then Connectors, then **Add custom connector**.
   - Name: `LifeFlow HQ`
   - Remote MCP server URL: paste the link.
   - Leave the advanced box (OAuth client ID and secret) empty. The link itself is the key.
4. Save, then turn the connector on in the conversation where Duet works ("+" menu, Connectors).

## What Duet can do
| Tool | What it returns |
|---|---|
| `what_needs_ali` | Cards waiting for your yes (who, what, why, recommendation), questions from the team you haven't answered, chats saying they need you. |
| `departments` | For every department: done in the last 7 days, doing now, next (from its missions). |
| `recent_room` | The last 15 meeting-room messages, oldest first, with who and what each was for. |
| `team_now` | Each department's state right now and the chats busy this minute. |
| `duet_notes` | The last 10 notes passed to the COO and whether each is passed, built or waiting. |
| `add_note_for_coo` | The only write. Text (max 400 characters), source `ali` (your words) or `duet` (its idea), urgency low, normal or high. It lands in the COO's inbox marked as from Duet. It is never your yes. |

## Safety
- Only a hash of the link is stored. It is never shown again and never written to a log.
- A wrong, old or revoked link gets the same plain "Not found". Nothing tells which.
- At most 120 uses an hour, and 20 notes an hour. Each use leaves one line in HQ's activity log with no content ("Claude read HQ: what_needs_ali", "Claude left a note for the COO (high)"). Reads are written once per tool every 5 minutes.
- Revoke any time with **Revoke** in the same place. If the link might have leaked, press **Make a new link** and update the connector in Claude.
- The link is part of the address, so it can show in the host's request logs. If a log ever leaks, or the link is pasted anywhere it shouldn't be, press Revoke and make a new link (Make a new link replaces the old one at once). Only one link can be live at a time; send one message per request (batches are refused).
