import { describe, expect, it } from "vitest";
import { createResponseQueue, earlyCancelLine, interrupts, isFillerTranscript } from "@/lib/voice-responses";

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
