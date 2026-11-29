/**
 * Every word Headquarters itself says to the owner and the team (owner, 2026-11-29; VOICE.md "Employee and manager, in
 * every interaction"): button answers in his words, controls the way he'd say them to a person, the team's acks, push
 * lines like a person texting, and the room's own notes. One place, so `tests/unit/hq-wording.test.ts` can check them all:
 * never "pending approval", "Approve", "Reject", "Submit", "Status:" or "needs your yes".
 */

/** His answers to an ask, in his words. */
export const ANSWERS = { yes: "Go for it", no: "Not yet", change: "Change something" } as const;

/** Pause and stop, the way he'd say them to the person. */
export const CONTROLS = {
  holdOne: (title: string) => `Hold on, ${title}`,
  stopTonight: "Stop for tonight",
  pauseAll: "Pause everything",
} as const;

/** The team's answers to an instruction, a pause and a finish. */
export const ACKS = {
  onIt: "Got it, on it.",
  holding: "Sure, holding.",
  doneLive: "Done, it's live.",
} as const;

/** A push is a person texting him: "Maya: one thing needs you tonight, the video." */
export const PUSH = {
  needsYou: (name: string, what: string, when = "tonight") => `${name}: one thing needs you ${when}, ${what}.`,
  justSaying: (name: string) => `${name}: nothing for you, just keeping you posted.`,
} as const;

/** The room's own notes, to the team and to him. */
export const ROOM = {
  /** On the owner's "Say that simpler" and on a held message, to the COO. */
  saySimpler: "Say that again simpler",
  /** Told to the agent whose message was held. */
  heldForCoo: "Held for the COO. It reads like a report, so he won't see it until it's said simpler.",
  shown: "Posted in the room.",
  replayed: "Already posted, so nothing new was added.",
  released: "Out in the room now.",
  rewritten: "Said simpler and out in the room now.",
  heldByHand: "Taken out of the room for now.",
  /** A key that isn't tied to anyone on the team can't speak in the room. */
  noSender: "This key isn't tied to anyone on the team, so it can't post in the room. The owner ties a key to a head in Headquarters settings.",
  senderFromKey: "Who sent it comes from your key, never from the message. Leave out from, role and author.",
  notYourLine: "That's another head's private line. Post in the room, or in your own line.",
  onlyCoo: "Only the COO can do that.",
  notFound: "That message isn't here.",
  notHeld: "That message isn't held.",
  alreadyHeld: "That message is already held.",
  clientIdTaken: "That message id was already used by someone else. Pick a new one.",
  toInRoomOnly: "Picking who hears it is for the room. A private line already reaches just that head.",
} as const;

/** What HQ tells him after he sends: true to the record (the team reads it on their next check), never "Got it". */
export const SENT = {
  room: "Sent to the room. The team picks it up on their next check.",
  privately: (title: string) => `Sent to the ${title}, just you two. They pick it up on their next check.`,
  /** The To: row picked some heads: they and the COO get it. */
  picked: (titles: string[]) =>
    `Sent to the ${titles.length === 1 ? titles[0] : `${titles.slice(0, -1).join(", ")} and ${titles[titles.length - 1]}`}. The COO gets a copy.`,
  /** His bubble under a message for picked heads. */
  sentTo: (n: number) => `Sent to ${n}`,
} as const;

/** His message's receipt, from records only (never a made-up "Got it"). */
export const RECEIPT = { sent: "Sent", seen: "Seen", answered: "Answered" } as const;

/** Holding Talk on the phone (v6 phone-recording). */
export const TALK = {
  hold: "Hold to talk",
  tap: "Talk",
  done: "Done talking",
  letGoSend: "Let go to send",
  letGoDrop: "Let go here to drop it",
  letGoLock: "Let go here for hands-free",
  listening: "Listening…",
  send: "Send",
  drop: "Drop it",
  replyingTo: (title: string) => `Replying to ${title}`,
  noWords: "Didn't catch that. Try again, or tap Type.",
} as const;

/** What a key can be tied to on the settings page. */
export const KEY_ROLE = { any: "Anyone on the team (can't post in the room)", label: "Who uses it" } as const;
