/**
 * One response per turn in a live call. The service refuses (or worse, answers twice) when a response is asked for while one is
 * running, so every request for an answer and every message that must not land mid-answer goes through here:
 *  - `request()` sends `response.create` now when nothing is running, otherwise remembers one wish (any number of asks while busy are one);
 *  - `item()` sends a conversation item (a circled picture, a tool result) now, or after the running response is done;
 *  - `done()` ends the response: queued items go first, then the one asked-for response.
 * Pure (the sender goes in), so it is tested without a call.
 */
export function createResponseQueue(send: (event: unknown) => void) {
  let active = false;
  let wanted = false;
  let items: unknown[] = [];
  const start = () => {
    active = true;
    wanted = false;
    send({ type: "response.create" });
  };
  return {
    /** A response is running (the service said so, or one was just asked for). */
    started() {
      active = true;
    },
    isActive: () => active,
    /** Asks for an answer: sent now if idle, else once when the running one is done. */
    request() {
      if (active) wanted = true;
      else start();
    },
    /** A message for the conversation: never lands in the middle of an answer. */
    item(event: unknown) {
      if (active) items.push(event);
      else send(event);
    },
    /** The running response is over (finished or cancelled). */
    done() {
      active = false;
      const queued = items;
      items = [];
      for (const e of queued) send(e);
      if (wanted) start();
    },
    /** The service said a response was already running: ours waits for it. */
    refused() {
      active = true;
      wanted = true;
    },
    pending: () => ({ wanted, items: items.length }),
  };
}

/** A response cancelled by speech this soon after it started is worth a diagnostic line (echo of its own voice is the usual cause). */
export const EARLY_CANCEL_MS = 1500;

/** The call's diagnostic line for an early cancel: counts and codes only, never words. */
export function earlyCancelLine(d: { afterMs: number; speechMs: number; micLevel: number; count: number }) {
  return `Voice early cancel: after=${Math.round(d.afterMs)}ms speech=${Math.round(d.speechMs)}ms mic=${d.micLevel.toFixed(3)} n=${d.count}`.slice(0, 200);
}

/** Speech over the skyling's voice must last this long to count as someone talking, not a clip or a noise burst. */
export const MIN_INTERRUPT_MS = 500;

const FILLER = new Set([
  "um",
  "uh",
  "umm",
  "uhh",
  "hmm",
  "hm",
  "mm",
  "mmm",
  "ah",
  "er",
  "erm",
  "huh",
  "oh",
  "eh",
  "hmmm",
  "euh",
  "heu",
  // the same hesitation sounds as Arabic is written (never "آه" or "اه": that is a yes)
  "امم",
  "اممم",
  "مم",
  "ممم",
  "همم",
]);

/**
 * What the transcriber made of a noise burst: nothing, one letter, or only filler sounds. Such a turn never gets an answer.
 * Letters of every script count as words (people talk to their skyling in Arabic and French too: a rule that kept only a to z
 * read a whole Arabic sentence as nothing, so its answer was taken back and the person had to say it again).
 */
export function isFillerTranscript(text: string) {
  const words = text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  return words.length === 0 || words.every((w) => (w.length < 2 && !/\p{N}/u.test(w)) || FILLER.has(w));
}

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * Her own words written back by the transcriber (her voice reached their mic): three words or more, every one of them a word she
 * has just said. A short word of theirs ("stop") is never taken for it, so it still interrupts.
 */
export function isEchoOf(transcript: string, herWords: string) {
  const words = wordsOf(transcript);
  if (words.length < 3) return false;
  const hers = new Set(wordsOf(herWords));
  return words.every((w) => hers.has(w));
}

/** Whether a turn may cut the skyling off: it began while she talked, lasted long enough, and the transcriber heard real words. */
export function interrupts(t: { speechMs: number; transcript: string }) {
  return t.speechMs >= MIN_INTERRUPT_MS && !isFillerTranscript(t.transcript);
}

/** The mic level (0 to 1) that counts as a person speaking, and how long it must stay below it, after speech, before the page ends the turn itself. */
export const SPEECH_LEVEL = 0.03;
export const QUIET_END_MS = 2000;

/**
 * The backstop for a turn that never ends because background sound keeps the service's own detector open: after real speech in
 * this turn, a mic that stays below speech for QUIET_END_MS ends it, once per turn, and only while no response is running.
 * Pure (levels and the clock go in), so it is tested without a call.
 */
export function createQuietEnd() {
  let open = false;
  let spoke = false;
  let quietSince: number | null = null;
  let fired = false;
  return {
    /** The service heard a turn begin. */
    begin() {
      open = true;
      spoke = false;
      quietSince = null;
      fired = false;
    },
    /** The turn ended by itself, or by Done: nothing left to back up. */
    end() {
      open = false;
    },
    /** One mic reading; true exactly once when the turn should be committed now. */
    level(level: number, now: number, busy: boolean) {
      if (!open || fired) return false;
      if (level >= SPEECH_LEVEL) {
        spoke = true;
        quietSince = null;
        return false;
      }
      if (!spoke || busy) return false;
      quietSince ??= now;
      if (now - quietSince < QUIET_END_MS) return false;
      fired = true;
      open = false;
      return true;
    },
  };
}

/** Their voice over hers must be this loud for this long before her voice steps back (it only gets quieter; the words decide the rest). */
export const DUCK_AFTER_MS = 250;
/** How quiet her voice goes while someone seems to be talking over her. */
export const DUCK_VOLUME = 0.2;
/** Their voice, measured at their own mic for this long while she talks, makes a short word ("stop", "wait") count as a real interruption. */
export const LOUD_INTERRUPT_MS = 200;

/**
 * Who owes whom an answer, by the clock alone. A real line (words the person said) is owed an answer until a response that was
 * created after that line began has finished properly. Noise never takes back an answer that is owed, and a real line with no
 * answer running gets one. Pure, so it is tested without a call.
 */
export function createAnswerDebt() {
  let lastReal = 0;
  let created = 0;
  let answered = 0;
  return {
    /** A turn with real words in it began at `at`. */
    real(at: number) {
      if (at > lastReal) lastReal = at;
    },
    /** A response was created now. */
    created(now: number) {
      created = now;
    },
    /** The running response finished; `completed` is false when it was cancelled or failed. */
    done(completed: boolean) {
      if (completed && created) answered = created;
    },
    owed: () => lastReal > answered,
  };
}

/** A call with nobody speaking (and nothing running) for this long ends by itself, quietly (owner, 2026-12-03). */
export const IDLE_END_MS = 60_000;

/** The note shown in place of a call that ended on its own. No paid reply is spoken for it. */
export const IDLE_END_NOTE = "Call ended. Tap to call again.";

/** Is a call idle? `lastTalk` is the last moment either side was speaking or a tool was running. Pure, so it is tested without a call. */
export const callIsIdle = (now: number, lastTalk: number, limitMs = IDLE_END_MS) => now - lastTalk > limitMs;

/**
 * Counts only the time people are talking, for the minutes a call uses (owner, 2026-12-03; server side: services/voice-talk.ts).
 * The person's own speech is the span from the service's "speech started" to its "speech stopped" (or to the page's own quiet end,
 * or to the end of the call). The skyling's side is the time its voice was really coming out of the speakers, counted frame by frame
 * from the meter on the playing audio; a long gap between frames (a hidden tab) adds nothing, which can only count less, and the
 * server's floor from the service's own audio tokens makes up for that.
 */
export function createTalkMeter() {
  let userMs = 0;
  let spanStart: number | null = null;
  let skylingMs = 0;
  let lastFrame: number | null = null;
  const MAX_FRAME_MS = 250;
  return {
    /** The service heard the person start. */
    userStarted(now: number) {
      spanStart ??= now;
    },
    /** The person stopped (or the page ended the turn itself). */
    userStopped(now: number) {
      if (spanStart != null) userMs += Math.max(0, now - spanStart);
      spanStart = null;
    },
    /** One meter frame: the skyling's voice level right now. */
    frame(now: number, voiceLevel: number) {
      if (lastFrame != null && voiceLevel > 0.02) skylingMs += Math.min(MAX_FRAME_MS, Math.max(0, now - lastFrame));
      lastFrame = now;
    },
    /** What was counted so far (an open speech span counts up to now). */
    total(now: number) {
      return { userMs: Math.round(userMs + (spanStart != null ? Math.max(0, now - spanStart) : 0)), skylingMs: Math.round(skylingMs) };
    },
  };
}
