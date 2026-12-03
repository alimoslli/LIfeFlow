import { describe, expect, it } from "vitest";
import { asksToLook, createLookGate, LOOK_WINDOW_MS, lookAllowedFor, saysYes } from "@/lib/look-gate";
import { POINT_PICTURE_MAX_MS } from "@/lib/screen-point";

// "It never looks unless they tell it to" (owner, 2026-12-03): the gate is code the model cannot pass on its own.
describe("what asks for a look", () => {
  it("English, Arabic and French asks", () => {
    for (const t of [
      "Look at my screen",
      "can you see this page?",
      "What's on my screen",
      "what am I looking at",
      "check this",
      "take a look",
      "this page please",
    ])
      expect(asksToLook(t), t).toBe(true);
    for (const t of ["شوف الشاشة", "شايف شو عندي", "اطلع على هالصفحة", "شو هاد؟"]) expect(asksToLook(t), t).toBe(true);
    for (const t of ["regarde mon écran", "tu vois cette page ?", "vois ça", "Regardez, s'il vous plaît"]) expect(asksToLook(t), t).toBe(true);
  });
  it("a request to do something else, or a video-like line, is not one", () => {
    for (const t of [
      "Add a to-do called Call the dentist",
      "Welcome back to the channel, today we review three phones",
      "I'll see you tomorrow",
      "move my shift to Friday",
      "",
      "um",
    ])
      expect(asksToLook(t), t).toBe(false);
  });
  it("a plain yes is short; a long sentence that starts with yes is not one", () => {
    for (const t of ["yes", "Yeah.", "yep", "ok", "sure", "go ahead", "آه", "اي", "إي", "تمام", "ماشي", "oui", "vas-y"]) expect(saysYes(t), t).toBe(true);
    for (const t of ["yes I want to add a to-do for the dentist tomorrow", "no", "maybe later", ""]) expect(saysYes(t), t).toBe(false);
  });
});

describe("the gate", () => {
  it("lets a look through only on the latest real line that asks, within 30 seconds, and exactly one look per line", () => {
    const g = createLookGate();
    expect(g.take(1000)).toEqual({ ok: false });
    g.heard("look at my screen", 1000);
    expect(g.take(1500)).toEqual({ ok: true, via: "asked" });
    expect(g.take(1600)).toEqual({ ok: false });
    g.heard("what's on my screen", 5000);
    expect(g.take(5000 + LOOK_WINDOW_MS + 1)).toEqual({ ok: false });
    g.heard("check this", 100_000);
    expect(g.take(100_000 + LOOK_WINDOW_MS)).toEqual({ ok: true, via: "asked" });
  });

  it("a newer line that does not ask takes the permission away", () => {
    const g = createLookGate();
    g.heard("look at my screen", 1000);
    g.heard("add a to-do for Friday", 2000);
    expect(g.take(2500)).toEqual({ ok: false });
  });

  it("filler, and the skyling's own echo, never ask for a look", () => {
    const g = createLookGate();
    g.heard("um", 1000);
    expect(g.take(1100)).toEqual({ ok: false });
    // her own words coming back through the microphone say "look at your screen"
    g.heard("Want me to look at your screen", 2000, "Sure. Want me to look at your screen");
    expect(g.take(2100)).toEqual({ ok: false });
    // and a video-like line with no look word
    g.heard("Welcome back to the channel everyone", 3000);
    expect(g.take(3100)).toEqual({ ok: false });
  });

  it("when the skyling asked first, a plain yes as the very next real line lets exactly one look through", () => {
    const g = createLookGate();
    g.heard("what is this thing", 1000);
    expect(g.take(1200)).toEqual({ ok: false });
    g.asked();
    g.heard("yeah", 5000);
    expect(g.take(5100)).toEqual({ ok: true, via: "yes" });
    expect(g.take(5200)).toEqual({ ok: false });
    // Arabic and French yes, too
    for (const yes of ["تمام", "oui", "vas-y"]) {
      const h = createLookGate();
      h.asked();
      h.heard(yes, 1000);
      expect(h.take(1100), yes).toEqual({ ok: true, via: "yes" });
    }
  });

  it("a yes with no question asked, or after another line, or too late, lets nothing through", () => {
    const a = createLookGate();
    a.heard("yes", 1000);
    expect(a.take(1100)).toEqual({ ok: false });
    const b = createLookGate();
    b.asked();
    b.heard("what time is it", 1000);
    b.heard("yes", 2000);
    expect(b.take(2100)).toEqual({ ok: false });
    const c = createLookGate();
    c.asked();
    c.heard("yes", 1000);
    expect(c.take(1000 + LOOK_WINDOW_MS + 1)).toEqual({ ok: false });
  });

  it("the server's mirror needs the line the page sent to ask (or be a plain yes)", () => {
    expect(lookAllowedFor("look at my screen")).toBe(true);
    expect(lookAllowedFor("yes")).toBe(true);
    expect(lookAllowedFor("Add a to-do")).toBe(false);
    expect(lookAllowedFor(undefined)).toBe(false);
    expect(lookAllowedFor("")).toBe(false);
  });

  it("a point is drawn only on a picture from the last two minutes", () => {
    expect(POINT_PICTURE_MAX_MS).toBe(120_000);
  });
});
