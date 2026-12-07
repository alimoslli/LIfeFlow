import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CompanionGlyph } from "@/components/sky/companion-glyph";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startOfLocalDay } from "@/lib/dates";
import { sunTimes } from "@/lib/day-clock";
import { chooseAmbient, liveAt, stillAmbient } from "@/components/desktop/skyling-ambient";
import { createGestures, DOUBLE_MS, DRAG_PX, PET_REST_MS, type GestureEvent } from "@/components/desktop/skyling-gestures";
import { ARRIVE_MS, createHandover, LEAVE_MS, momentAt, nameOf, RECHECK_MS, watchMoment, wearsNight, type Phase } from "@/components/desktop/skyling-moment";
import type { CompanionKey } from "@/lib/companions";

// Skylings for Mac: the skyling window stays open for days, so it looks at the sky again every minute, hands over, and tells
// a click from a double-click, a pet and a drag.
const TZ = "America/New_York";
const DAY = "2026-06-10";
const { rise, set } = sunTimes(DAY, TZ);
const at = (minute: number) => startOfLocalDay(DAY, TZ).getTime() + minute * 60_000;

describe("the moment, from the real sun in the person's zone", () => {
  it("follows Today's rule: Dawn, Ray, Goldie, Twinkle with its glow, Dreamy asleep", () => {
    const m = (min: number) => momentAt("sky", TZ, at(min));
    expect(m(rise - 30).key).toBe("dawn");
    expect(m(12 * 60).key).toBe("ray");
    expect(m(set - 30).key).toBe("goldie");
    expect(m(set + 10)).toMatchObject({ key: "star", glow: true, night: true });
    expect(m(set + 70)).toMatchObject({ key: "star", glow: false });
    expect(m(23 * 60 + 30)).toMatchObject({ key: "moon", sleep: true, night: true });
    expect(m(rise - 100)).toMatchObject({ key: "moon", sleep: true });
    expect(m(12 * 60).sleep).toBe(false);
    expect(m(rise + 20).morning).toBe(true);
  });

  it("a skyling the person chose stays theirs all day and night, only its look follows the sky", () => {
    for (const min of [rise - 30, 12 * 60, set + 10, 23 * 60 + 30]) expect(momentAt("star", TZ, at(min)).key).toBe("star");
    expect(momentAt("star", TZ, at(set + 10)).glow).toBe(true);
    expect(momentAt("ray", TZ, at(set + 10)).glow).toBe(false);
    // night colours only for the night's own, and only after dark
    expect(wearsNight(momentAt("moon", TZ, at(12 * 60)))).toBe(false);
    expect(wearsNight(momentAt("moon", TZ, at(23 * 60 + 30)))).toBe(true);
    expect(wearsNight(momentAt("ray", TZ, at(23 * 60 + 30)))).toBe(false);
  });

  it("its name is the one they gave it, else whoever is up", () => {
    expect(nameOf("Pip", "moon")).toBe("Pip");
    expect(nameOf(null, "moon")).toBe("Dreamy");
    expect(nameOf(null, "star")).toBe("Twinkle");
  });
});

describe("it re-checks the moment while the window stays open", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("goes Goldie, Twinkle (glow, then none), Dreamy asleep, then Dawn, one minute at a time, with no reload", () => {
    vi.setSystemTime(at(set - 30));
    const seen: string[] = [];
    const w = watchMoment({
      choice: "sky",
      tz: TZ,
      onStart: (m) => seen.push(`start:${m.key}`),
      onChange: (m, before) => seen.push(`${before.key}>${m.key}${m.glow ? "+glow" : ""}${m.sleep ? "+sleep" : ""}`),
    });
    const runTo = (minute: number) => vi.advanceTimersByTime(at(minute) - Date.now());
    runTo(set + 10); // sunset
    runTo(set + 70); // Twinkle's first hour is over: same skyling, no handover needed
    runTo(23 * 60 + 5); // it is late: Dreamy, asleep
    runTo(24 * 60 + rise - 60); // the next first light, still in the same open window
    w.stop();
    expect(seen[0]).toBe("start:goldie");
    expect(seen).toContain("goldie>star+glow");
    expect(seen.some((s) => s.startsWith("star>moon"))).toBe(true);
    expect(seen).toContain("moon>moon+sleep"); // at 23:00 the same Dreamy falls asleep (no handover)
    expect(seen[seen.length - 1]).toMatch(/^moon>dawn/); // first light, in the same open window (still dozing until sunrise)
    // Twinkle's glow going out is a change of the same skyling (no handover)
    expect(seen).toContain("star>star");
  });

  it("looks only once a minute, and says nothing when nothing changed", () => {
    vi.setSystemTime(at(12 * 60));
    const changes = vi.fn();
    const w = watchMoment({ choice: "sky", tz: TZ, onStart: () => {}, onChange: changes });
    vi.advanceTimersByTime(RECHECK_MS * 30);
    expect(changes).not.toHaveBeenCalled();
    w.stop();
    vi.advanceTimersByTime(RECHECK_MS * 600);
    expect(changes).not.toHaveBeenCalled();
  });

  it("a woken laptop notices at once when asked to check", () => {
    vi.setSystemTime(at(set - 100));
    const changes = vi.fn();
    const w = watchMoment({ choice: "sky", tz: TZ, onStart: () => {}, onChange: changes });
    vi.setSystemTime(at(set + 10)); // the clock jumped (sleep) without the timer running
    w.check();
    expect(changes).toHaveBeenCalledTimes(1);
    w.stop();
  });
});

describe("the handover", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const steps = (reduced = false) => {
    const log: { shown: CompanionKey; phase: Phase }[] = [];
    const h = createHandover({ initial: "goldie", onChange: (s) => log.push(s) });
    return { h, log, reduced };
  };

  it("the old one leaves, then the new one arrives, then it is steady", () => {
    const { h, log } = steps();
    h.to("star");
    expect(log.at(-1)).toEqual({ shown: "goldie", phase: "leaving" }); // the old one is still the one shown, waving and slipping away
    vi.advanceTimersByTime(LEAVE_MS);
    expect(log.at(-1)).toEqual({ shown: "star", phase: "arriving" });
    vi.advanceTimersByTime(ARRIVE_MS);
    expect(log.at(-1)).toEqual({ shown: "star", phase: "steady" });
  });

  it("a second change in the middle goes straight to the newest", () => {
    const { h, log } = steps();
    h.to("star");
    vi.advanceTimersByTime(LEAVE_MS + 100);
    h.to("moon");
    vi.advanceTimersByTime(LEAVE_MS + ARRIVE_MS);
    expect(log.at(-1)).toEqual({ shown: "moon", phase: "steady" });
    expect(h.state().shown).toBe("moon");
  });

  it("with reduced motion nothing leaves: the new one is there at once", () => {
    const { h, log } = steps();
    h.to("star", true);
    expect(log.at(-1)).toEqual({ shown: "star", phase: "arriving" });
    expect(log.some((s) => s.phase === "leaving")).toBe(false);
  });
});

describe("telling a click from a double-click, a pet and a drag", () => {
  let t = 0;
  const events: GestureEvent[] = [];
  const g = () => createGestures({ now: () => t, emit: (e) => events.push(e) });
  beforeEach(() => {
    t = 1000;
    events.length = 0;
  });
  const types = () => events.map((e) => e.type);

  it("a single click is reported at once, on release, with no waiting for a second", () => {
    const x = g();
    x.down(10, 10);
    x.up();
    expect(types()).toEqual(["click"]);
  });

  it("two clicks close together are a click and then a double: the second never toggles again", () => {
    const x = g();
    x.down(10, 10);
    x.up();
    t += DOUBLE_MS - 50;
    x.down(10, 10);
    x.up();
    expect(types()).toEqual(["click", "double"]);
    // a third click is a fresh single click
    t += 100;
    x.down(10, 10);
    x.up();
    expect(types()).toEqual(["click", "double", "click"]);
  });

  it("two clicks far apart are two clicks", () => {
    const x = g();
    x.down(10, 10);
    x.up();
    t += DOUBLE_MS + 100;
    x.down(10, 10);
    x.up();
    expect(types()).toEqual(["click", "click"]);
  });

  it("a press that moves is a drag (never a click), and the move is passed on", () => {
    const x = g();
    x.down(100, 100);
    x.move(100 + DRAG_PX - 1, 100); // still a tap
    expect(events).toEqual([]);
    x.move(130, 100);
    x.move(140, 110);
    x.up();
    expect(types()).toEqual(["dragStart", "drag", "drag", "dragEnd"]);
    expect(events[1]).toEqual({ type: "drag", dx: 30, dy: 0 });
    expect(events[2]).toEqual({ type: "drag", dx: 10, dy: 10 });
  });

  it("a drag between two clicks is not a double-click", () => {
    const x = g();
    x.down(0, 0);
    x.up();
    t += 100;
    x.down(0, 0);
    x.move(50, 0);
    x.up();
    t += 100;
    x.down(0, 0);
    x.up();
    expect(types()).toEqual(["click", "dragStart", "drag", "dragEnd", "click"]);
  });

  it("moving back and forth over it with the button up is a pet, once, then it rests", () => {
    const x = g();
    let px = 0;
    const stroke = (to: number) => {
      const dir = Math.sign(to - px);
      while (px !== to) {
        px += dir * 4;
        t += 40;
        x.move(px, 50);
      }
    };
    x.move(0, 50);
    stroke(24);
    stroke(0);
    stroke(24);
    stroke(0);
    expect(types()).toEqual(["pet"]);
    // more strokes straight away don't pet again until it has had its rest
    stroke(24);
    stroke(0);
    stroke(24);
    stroke(0);
    expect(types()).toEqual(["pet"]);
    t += PET_REST_MS;
    x.move(px, 50);
    stroke(24);
    stroke(0);
    stroke(24);
    stroke(0);
    expect(types()).toEqual(["pet", "pet"]);
  });

  it("one pass over it, a tremble of the hand, or slow strokes are not petting", () => {
    const x = g();
    x.move(0, 0);
    for (let i = 0; i < 40; i++) x.move(i * 3, 0); // walking across it
    for (let i = 0; i < 30; i++) {
      t += 20;
      x.move(100 + (i % 2), 0); // a one pixel tremble
    }
    expect(types()).toEqual([]);
    // real strokes, but too slowly: the turns fall out of the window
    let px = 200;
    for (let k = 0; k < 4; k++) {
      px += k % 2 ? -20 : 20;
      t += 3000;
      x.move(px, 0);
    }
    expect(types()).toEqual([]);
  });

  it("pressing the button while moving never pets", () => {
    const x = g();
    x.down(0, 0);
    for (let i = 0; i < 12; i++) x.move(i % 2 ? 10 : 0, 0);
    expect(types()).not.toContain("pet");
  });
});

describe("what it does on its own comes from the real day", () => {
  const blocks = [
    { cat: "class" as const, start: 100, end: 200 },
    { cat: "work" as const, start: 300, end: 400 },
  ];
  it("knows when a class or a shift is live, from the calendar's own times", () => {
    expect(liveAt(blocks, 150)).toBe("class");
    expect(liveAt(blocks, 350)).toBe("work");
    expect(liveAt(blocks, 250)).toBeUndefined();
    expect(liveAt(blocks, 200)).toBeUndefined();
  });
  it("reads in class and sips on a shift, never with nothing live, and never asleep", () => {
    expect(chooseAmbient({ live: "class", morning: false, sleep: false, roll: 0.1 })).toMatchObject({ kind: "act", pose: "read" });
    expect(chooseAmbient({ live: "work", morning: false, sleep: false, roll: 0.1 })).toMatchObject({ kind: "act", pose: "sip" });
    const none = chooseAmbient({ live: undefined, morning: false, sleep: false, roll: 0.1 });
    expect(none.kind === "act").toBe(false);
    expect(chooseAmbient({ live: "class", morning: false, sleep: true, roll: 0.1 })).toEqual({ kind: "idle" });
    expect(chooseAmbient({ live: undefined, morning: true, sleep: false, roll: 0.1 })).toMatchObject({ kind: "act", pose: "stretch" });
    expect(chooseAmbient({ live: undefined, morning: false, sleep: false, roll: 0.5 })).toEqual({ kind: "walk" });
    expect(chooseAmbient({ live: undefined, morning: false, sleep: false, roll: 0.95 })).toEqual({ kind: "idle" });
  });
  it("with reduced motion only the still picture of what is true, no schedule", () => {
    expect(stillAmbient("class")).toBe("read");
    expect(stillAmbient("work")).toBe("sip");
    expect(stillAmbient(undefined)).toBeNull();
  });
});

describe("the picture", () => {
  const draw = (props: { glow?: boolean; float?: boolean }) =>
    renderToStaticMarkup(createElement(CompanionGlyph, { companion: "star", night: true, ...props }));
  it("Twinkle's sunset glow changes the picture, and a floating Dreamy has no boots or ground shadow", () => {
    expect(draw({ glow: true })).not.toBe(draw({ glow: false }));
    const rows = (svg: string) => [...svg.matchAll(/M\d+ (\d+)h1v1h-1z/g)].map((m) => Number(m[1]));
    expect(Math.max(...rows(draw({})))).toBeGreaterThanOrEqual(21);
    expect(Math.max(...rows(draw({ float: true })))).toBeLessThan(21);
  });
});
