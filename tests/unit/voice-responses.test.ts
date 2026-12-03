import { describe, expect, it } from "vitest";
import {
  createAnswerDebt,
  createQuietEnd,
  createResponseQueue,
  earlyCancelLine,
  interrupts,
  isEchoOf,
  isFillerTranscript,
  QUIET_END_MS,
  SPEECH_LEVEL,
} from "@/lib/voice-responses";

describe("quiet end of a turn the service never closes", () => {
  const loud = SPEECH_LEVEL + 0.05;
  it("fires once after speech then a quiet mic for the full wait", () => {
    const q = createQuietEnd();
    q.begin();
    expect(q.level(loud, 0, false)).toBe(false);
    expect(q.level(0, 100, false)).toBe(false);
    expect(q.level(0, 100 + QUIET_END_MS - 1, false)).toBe(false);
    expect(q.level(0, 100 + QUIET_END_MS, false)).toBe(true);
    expect(q.level(0, 100 + QUIET_END_MS * 3, false)).toBe(false);
  });
  it("never fires without speech in the turn, outside a turn, or after the turn ended", () => {
    const q = createQuietEnd();
    expect(q.level(loud, 0, false)).toBe(false);
    expect(q.level(0, 5000, false)).toBe(false);
    q.begin();
    expect(q.level(0, 0, false)).toBe(false);
    expect(q.level(0, 9000, false)).toBe(false);
    q.begin();
    q.level(loud, 0, false);
    q.end();
    expect(q.level(0, 9000, false)).toBe(false);
  });
  it("sound coming back restarts the wait; a running response holds it off", () => {
    const q = createQuietEnd();
    q.begin();
    q.level(loud, 0, false);
    q.level(0, 100, false);
    q.level(loud, 900, false);
    expect(q.level(0, 1000, false)).toBe(false);
    expect(q.level(0, 1000 + QUIET_END_MS - 1, false)).toBe(false);
    expect(q.level(0, 5000, true)).toBe(false);
    expect(q.level(0, 5001, false)).toBe(true);
  });
  it("is once per turn, and a new turn can fire again", () => {
    const q = createQuietEnd();
    q.begin();
    q.level(loud, 0, false);
    q.level(0, 10, false);
    expect(q.level(0, 10 + QUIET_END_MS, false)).toBe(true);
    q.begin();
    q.level(loud, 5000, false);
    q.level(0, 5010, false);
    expect(q.level(0, 5010 + QUIET_END_MS, false)).toBe(true);
  });
});

const make = () => {
  const sent: string[] = [];
  const q = createResponseQueue((e) => {
    const m = e as { type: string; item?: { type?: string } };
    sent.push(m.item?.type ? `${m.type}:${m.item.type}` : m.type);
  });
  return { q, sent };
};

describe("response queue", () => {
  it("asks at once when idle, and many asks while busy are one", () => {
    const { q, sent } = make();
    q.request();
    q.request();
    q.request();
    expect(sent).toEqual(["response.create"]);
    q.done();
    expect(sent).toEqual(["response.create", "response.create"]);
    q.done();
    expect(sent.length).toBe(2);
  });
  it("holds a message until the running response is over, and sends it before the next response", () => {
    const { q, sent } = make();
    q.request();
    q.item({ type: "conversation.item.create", item: { type: "message" } });
    q.request();
    expect(sent).toEqual(["response.create"]);
    q.done();
    expect(sent).toEqual(["response.create", "conversation.item.create:message", "response.create"]);
  });
  it("sends a message straight away when nothing is running", () => {
    const { q, sent } = make();
    q.item({ type: "conversation.item.create", item: { type: "message" } });
    expect(sent).toEqual(["conversation.item.create:message"]);
  });
  it("a service-reported running response makes the ask wait", () => {
    const { q, sent } = make();
    q.refused();
    expect(sent).toEqual([]);
    q.done();
    expect(sent).toEqual(["response.create"]);
  });
  it("started() from the service blocks an ask until done", () => {
    const { q, sent } = make();
    q.started();
    q.request();
    expect(sent).toEqual([]);
    q.done();
    expect(sent).toEqual(["response.create"]);
  });
});

describe("what interrupts", () => {
  it("noise and filler never do", () => {
    for (const t of ["", "  ", "um", "Uh, hmm.", "a", "mm-hm"]) expect(isFillerTranscript(t)).toBe(true);
    expect(isFillerTranscript("Wait, no")).toBe(false);
    expect(interrupts({ speechMs: 900, transcript: "" })).toBe(false);
    expect(interrupts({ speechMs: 900, transcript: "um" })).toBe(false);
  });
  it("needs real words that lasted long enough", () => {
    expect(interrupts({ speechMs: 200, transcript: "Done. I added it to your list." })).toBe(false);
    expect(interrupts({ speechMs: 800, transcript: "Actually make it Friday" })).toBe(true);
  });
  it("the diagnostic line holds numbers only", () => {
    expect(earlyCancelLine({ afterMs: 812.4, speechMs: 640, micLevel: 0.0213, count: 1 })).toBe("Voice early cancel: after=812ms speech=640ms mic=0.021 n=1");
  });
});

describe("words in any language are words (owner, 2026-12-03: he speaks Arabic and French to his skyling)", () => {
  it("an Arabic or French sentence is never read as noise", () => {
    for (const said of ["شو عندي بكرا", "آه", "اه ضيفها", "إيه ده", "لا", "oui", "ça va", "à demain", "non", "5", "yes", "ok", "no"])
      expect(isFillerTranscript(said), said).toBe(false);
  });
  it("silence, one letter and hesitation sounds still are", () => {
    for (const said of ["", "  ", ".", "um", "Hmm.", "uh, um", "a", "euh", "ممم", "امم"]) expect(isFillerTranscript(said), said).toBe(true);
  });
  it("real Arabic words over her voice interrupt her", () => {
    expect(interrupts({ speechMs: 900, transcript: "استني شوي" })).toBe(true);
    expect(interrupts({ speechMs: 900, transcript: "ممم" })).toBe(false);
  });
});

describe("who is owed an answer", () => {
  it("real words are owed one until a response created after them finishes properly", () => {
    const d = createAnswerDebt();
    expect(d.owed()).toBe(false);
    d.real(100);
    expect(d.owed()).toBe(true);
    d.created(200);
    d.done(false); // cancelled
    expect(d.owed()).toBe(true);
    d.created(300);
    d.done(true);
    expect(d.owed()).toBe(false);
  });
  it("a transcript that arrives after its answer finished owes nothing; newer words do", () => {
    const d = createAnswerDebt();
    d.created(500);
    d.done(true);
    d.real(400);
    expect(d.owed()).toBe(false);
    d.real(900);
    expect(d.owed()).toBe(true);
  });
});

describe("her own words coming back through their mic", () => {
  const hers = "Done. I added it to your list. Anything else for tonight?";
  it("three words or more that are all hers are an echo", () => {
    expect(isEchoOf("Done. I added it to your list.", hers)).toBe(true);
    expect(isEchoOf("added it to your list", hers)).toBe(true);
  });
  it("a short word of theirs, or any word that is not hers, is never an echo", () => {
    expect(isEchoOf("stop", hers)).toBe(false);
    expect(isEchoOf("done", hers)).toBe(false);
    expect(isEchoOf("I added it to your calendar instead", hers)).toBe(false);
    expect(isEchoOf("شو عندي بكرا", hers)).toBe(false);
  });
});
