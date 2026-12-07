# Talking to HQ from WhatsApp (owner's one-time set-up)

Owner, 2026-12-03 (through LF Managing Agents, "yes send it to LF HQ"): one WhatsApp contact, **LifeFlow HQ**, where you write to the team and they answer in the same thread.

## How it works

- What you write there becomes your message in HQ's room, exactly like typing it in HQ, and the "LifeFlow HQ wake" task pokes the chat it is for (the same 12 wakes an hour; set up in `wake-setup.md`).
- Start with **@name** to write to one head on their private line: `@CFO what did we spend this week?`. Names that work: COO, Engineering (eng, dev), Design (product), Research, Marketing (growth), QA (quality, security), Support (cs), AI Lab (lab), Finance (CFO, money). With no @, or a name it doesn't know, it goes to the room for the COO, who decides who answers.
- When a head answers **one of your WhatsApp messages**, a copy comes back to WhatsApp with its name first ("COO: …"). Everything else stays in HQ. Whether briefs and decision cards should come to WhatsApp too is your call (asked through the COO).
- Plain text only, cut at 1,200 characters; the full answer is in HQ.

## Kept safe

- Twilio signs every message; anything unsigned is dropped. Only your own number, writing to the HQ number, is taken. Every other number gets no answer at all.
- Your words are only ever a message in the room; nothing in them changes what runs.
- Replies go only to your number. HQ never holds app users' content, so none can reach WhatsApp (which passes through Meta).
- WhatsApp lets a business write to you freely only for 24 hours after your last message there. After that, replies wait in HQ; write anything on WhatsApp to open the window again.
- At most 60 of your messages an hour are taken, and at most 30 replies an hour are sent.
- Only words for you come back: messages between heads (hand-offs, blockers, disagreements, wins) stay in HQ, and so does a late answer to a message older than 24 hours.
- What you write here counts exactly like words you type in HQ's room, no more. Decision cards are still answered only by tapping them in HQ, behind your two-step sign-in. Anyone holding your phone could write as you, so keep a screen lock on it.
- No model is called by this line. Each wake is one turn in a chat on your Claude subscription.

## Steps

1. Get a **new business number** for HQ in Twilio (Phone Numbers, Buy a number). Not your personal number, and not the number app users text their skyling on: HQ refuses to switch on if it is either.
2. In Twilio, open Messaging, then Senders, then WhatsApp senders, and register that number as a WhatsApp sender with the display name **LifeFlow HQ** (Meta approves the name; it can take a day).
3. On that sender, set "Webhook URL for incoming messages" to `https://<your app address>/api/hq/whatsapp`, method POST. It must be exactly `APP_URL` followed by `/api/hq/whatsapp` (same `https`, same host, no slash at the end), because Twilio's signature covers it; if they differ, every message is dropped without a word.
   **When `HQ_HOST` is set (the domain move), the address is the HQ host instead:** `https://<HQ_HOST>/api/hq/whatsapp` (for example `https://hq.skylingsapp.com/api/hq/whatsapp`), POST, no slash at the end and no query string. The app host answers 404 on `/api/hq`, and the signature is checked against the HQ address. Change the Twilio console's webhook URL together with setting `HQ_HOST`, in the same step; if either one is changed alone, every message is dropped silently, with no error anywhere.
4. In Vercel, open Settings, then Environment Variables. For Production, add:
   - `HQ_WHATSAPP_FROM`: the HQ number, like +14045550199
   - `HQ_WHATSAPP_OWNER`: your own WhatsApp number, like +14045550134
   - `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` if they aren't there yet (the texting plan uses the same ones).
5. Redeploy, then save **LifeFlow HQ** in your contacts and send "hi". It shows in HQ's room and the COO answers here.

To turn it off, delete `HQ_WHATSAPP_FROM` (or `HQ_WHATSAPP_OWNER`) and redeploy. Until every setting is there, the address answers "Not found" and nothing is taken or sent.

## Costs

Twilio charges for the number (about $1 to $2 a month) and a small fee per WhatsApp message each way; Meta adds its own fee for business messages. Check Twilio's current WhatsApp pricing before you set it up.
