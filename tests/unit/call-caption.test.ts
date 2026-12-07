import { describe, expect, it } from "vitest";
import { CAPTION_LIVE_MS, CAPTION_MAX_CHARS, CAPTION_STAY_MS, captionText, nextCaption, stayFor } from "@/lib/call-caption";
import { cleanLabel, parsePointArgs } from "@/lib/screen-point";

// The one caption line of a call on Skylings for Mac (owner's yes, 2026-12-03).
describe("the call's caption line", () => {
  it("is plain text: no markdown, links or control characters, one space between words", () => {
    expect(captionText("  **Sure**, `done`.\n\nSee https://example.com/x now\u0007 ")).toBe("Sure , done . See now");
  });

  it("is never more than two short lines: a long sentence shows its last words, starting on a whole word", () => {
    const long = "word ".repeat(60).trim();
    const t = captionText(long);
    expect(t.length).toBeLessThanOrEqual(CAPTION_MAX_CHARS);
    expect(t.startsWith("…")).toBe(true);
    expect(t.endsWith("word")).toBe(true);
    expect(captionText("short and sweet")).toBe("short and sweet");
  });

  it("the newer line replaces the older: what was heard, then what is being said, then what is heard", () => {
    let c = nextCaption(null, { who: "you", text: "Add a to-do for Friday", final: true });
    expect(c).toMatchObject({ who: "you", text: "Add a to-do for Friday" });
    c = nextCaption(c, { who: "her", text: "Sure", final: false });
    c = nextCaption(c, { who: "her", text: "Sure, adding it now", final: false });
    expect(c).toEqual({ who: "her", text: "Sure, adding it now", final: false });
    c = nextCaption(c, { who: "you", text: "Thanks", final: true });
    expect(c?.who).toBe("you");
  });

  it("an empty or filler-only heard line never replaces what is showing (a dropped noise line is never shown)", () => {
    const showing = { who: "her" as const, text: "Here you go", final: true };
    expect(nextCaption(showing, { who: "you", text: "   ", final: true })).toBe(showing);
    expect(nextCaption(showing, { who: "you", text: "um", final: true })).toBe(showing);
    expect(nextCaption(showing, { who: "you", text: "Hmm.", final: true })).toBe(showing);
    expect(nextCaption(null, { who: "you", text: "uh", final: true })).toBeNull();
    // and her words are only ever replaced by real ones
    expect(nextCaption(showing, { who: "her", text: "", final: false })).toBe(showing);
  });

  it("fades a few seconds after the turn, and a line still coming is kept longer", () => {
    expect(stayFor({ who: "her", text: "x", final: true })).toBe(CAPTION_STAY_MS);
    expect(stayFor({ who: "her", text: "x", final: false })).toBe(CAPTION_LIVE_MS);
    expect(CAPTION_STAY_MS).toBeGreaterThanOrEqual(3000);
    expect(CAPTION_STAY_MS).toBeLessThanOrEqual(6000);
  });
});

// The point the model sends: 0 to 1 in the newest picture. A spot outside it is a guess, so it is refused, never clamped.
describe("point_at_screen's arguments", () => {
  it("takes x and y from 0 to 1 and an optional short label", () => {
    expect(parsePointArgs('{"x":0.25,"y":0.5,"label":"Submit"}')).toEqual({ ok: true, point: { x: 0.25, y: 0.5, label: "Submit" } });
    expect(parsePointArgs('{"x":0,"y":1}')).toEqual({ ok: true, point: { x: 0, y: 1 } });
  });
  it("drops a point outside the picture or not a number, in plain words", () => {
    for (const bad of ['{"x":1.2,"y":0.5}', '{"x":-0.01,"y":0.5}', '{"x":0.5}', '{"x":"0.5","y":0.5}', '{"x":null,"y":0.2}', "not json", "{}"]) {
      const r = parsePointArgs(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).not.toMatch(/model|token|setting|json/i);
    }
  });
  it("keeps a label to four plain words, never a link", () => {
    expect(cleanLabel("The big blue Submit button right here")).toBe("The big blue Submit");
    expect(cleanLabel("see https://evil.example/x")).toBe("see");
    expect(cleanLabel("<b>Save</b>")).toBe("b Save b");
    expect(cleanLabel("   ")).toBeUndefined();
    expect(cleanLabel(5)).toBeUndefined();
    expect(cleanLabel("x".repeat(100))?.length).toBeLessThanOrEqual(40);
  });
});
