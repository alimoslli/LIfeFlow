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
  /** Letting one head, or everyone, start again. One tap, like the pause. */
  carryOn: "Carry on",
  everyoneCarryOn: "Everyone carry on",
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
  noSender: "This key isn't tied to anyone on the team, so it can't say anything. The owner ties a key to a head in Headquarters settings.",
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
  deaf: "Your phone won't let me listen here. Tap the box, then the microphone on your keyboard.",
} as const;

/** What a key can be tied to on the settings page. */
export const KEY_ROLE = {
  any: "Anyone on the team (can't post in the room)",
  /** A shared key the owner let speak for its chat (migration 0085). */
  byChat: "Every chat in the cloud environment. Each one speaks as the head its chat belongs to.",
  label: "Who uses it",
} as const;

/**
 * The rulebook's words (RULEBOOK.md 1, 9 and the ladder; Track 1 step 5): what a paused or over-budget agent is told, what
 * the owner sees after a tap, the slips line on a head's sheet, and each consequence's plain detail.
 */
export const RULES = {
  /** To an agent whose call was refused while it is paused (the route answers 423). */
  pausedAgent: "Paused by the owner, so nothing was saved. You can still read your inbox and check in. Wait until he says carry on.",
  pausedCompany: "Everyone is paused by the owner, so nothing was saved. You can still read your inbox and check in. Wait until he says carry on.",
  pausedAuto:
    "Paused because this month's budget ran out, so nothing was saved. You can still read your inbox, check in and settle a step that already ran. The owner decides what's next.",
  /** To an agent whose spend would pass its budget (nothing set aside, and it is paused). */
  overBudget: "That's over your budget for this month, so nothing was set aside and you're paused. The owner decides what's next.",
  /** To a shared key (no head of its own) while someone on the team is held: it can't prove whose work it is. */
  pausedShared:
    "Someone on the team is paused and this key isn't tied to one person, so nothing was saved. You can still read your inbox and check in. Use your own key, or wait until he says carry on.",
  holdExpired: "That hold ran out, so it already counts as used and can't be given back. Settle it with what it really cost.",
  /** On a head's sheet when this month's budget is spent: carrying on doesn't refill it. */
  overBudgetLine: "Over this month's budget. Carrying on won't refill it: they'll stop at the next paid step unless you raise it in Settings.",
  noReserve: "Set it aside first with spend reserve, then settle it with what it really cost.",
  /** What he sees after a tap. */
  holding: (title: string) => `Holding the ${title}. They stop at their next check.`,
  alreadyHolding: (title: string) => `The ${title} is already holding.`,
  carriesOn: (title: string) => `The ${title} carries on.`,
  everyoneHolding: "Everyone's holding. They stop at their next check.",
  alreadyEveryone: "Everyone's already holding.",
  everyoneCarriesOn: "Everyone carries on.",
  notHolding: "Nobody was holding, so nothing changed.",
  budgetSaved: (title: string, dollars: string | null) => (dollars ? `The ${title} has ${dollars} a month now.` : `The ${title} has no budget limit now.`),
  /** The slips line on a head's sheet (this month, from the consequence log only). */
  slips: (n: number) => (n === 0 ? "No slips this month" : n === 1 ? "1 slip this month" : `${n} slips this month`),
  /** The line on a desk and a sheet while they hold. */
  holdingLine: "Holding",
  everyoneHoldingLine: "Everyone's holding",
  /** Each consequence's detail, fixed words only. */
  detail: {
    budget: "Went over this month's budget, so it was paused.",
    budgetSettled: "Spent past this month's budget, so it was paused.",
    voice: "Wrote something like a report, so it was held for the COO.",
    paused: "Tried to work while paused.",
    noHead: (keyName: string) => `A key with no head ("${keyName}") tried to say something.`,
  },
} as const;

/** The office's own words for a seat no one is in yet (owner, 2026-11-29: a desk always says something useful). */
/** Duet, the Chief of Staff: works with him in the Claude app, so the desk has one fixed, true line and no controls. */
export const STAFF_DESK = {
  line: "Works with you in the Claude app",
} as const;

export const OFFICE = {
  notHired: "Not hired yet",
  hire: "Ask the COO to hire them",
} as const;

/** The layer between him and his agents (LAYER.md): the tags on a bubble, the Needs you list and each head's trust setting. */
export const LAYER = {
  needsYouTag: "Needs you",
  answeredTag: "Answered",
  headsUpTag: "Heads up",
  doneTag: "Done",
  /** The small button that opens the brief the agent wrote for itself. */
  sentAs: "Sent as",
  hideBrief: "Hide it",
  briefLabel: "The brief it wrote for itself",
  /** The Chief of Staff writes hers for the head who does the work. */
  briefLabelStaff: "The brief she wrote for whoever does it",
  reply: "Reply",
  /** Over the open questions under the card. */
  questionsHeading: "Waiting on your answer",
  trustHeading: "How much they tell you",
  trustEverything: "Tell me everything important",
  trustQuiet: "Just questions and the result",
  trustSaved: (title: string, quiet: boolean) =>
    quiet ? `The ${title} will only bring you questions and the result.` : `The ${title} will tell you everything important.`,
  pickTrust: "Pick one of the two choices.",
  /** Told to an agent. */
  briefNeeded: "A message marked understood needs the brief you wrote for yourself. Add it with --brief-file.",
  briefOnlyUnderstood: "A brief goes only with a message marked understood.",
  pictureOnlyDone: "A picture goes only with a message marked done.",
  pictureMissing: "That picture isn't in HQ. Upload it first.",
  badLevel: "That level isn't one the room knows. Use the ones in your instructions.",
  toNeeded: "A hand-off, a blocker or a disagreement needs the head it is for. Add it with --to.",
  toOnlyBetween: "Say who it is for only on a hand-off, a blocker, a disagreement or a win.",
  toBadHead: "Say which head it is for by its role.",
  toYourself: "A message between heads can't be for yourself.",
  handOffTag: "Hand-off",
  blockedTag: "Blocked",
  disagreementTag: "Disagreement",
  winTag: "Win",
  roomLead: "Hand-offs, blockers, disagreements and wins between your team.",
  roomEmpty: "Nothing has changed hands between them lately.",
} as const;
