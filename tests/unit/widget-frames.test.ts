import { describe, expect, it } from "vitest";
import { endMoment, liveCandidate } from "@/lib/native-live";
import { pixelKey, pixelPathsOfKey } from "@/components/day-clock/pixel-icons";
import {
  FRAME_POINTS,
  MAX_FRAMES_PER_SET,
  clockDataFromDay,
  frameInstant,
  frameJobs,
  frameMinutes,
  frameName,
  iconName,
  withinBudget,
  type DayLike,
} from "@/lib/widget-frames";

const item = (id: string, kind: string, startsAt: string, endsAt: string | null, extra = {}) => ({
  id,
  kind,
  title: id,
  icon: "calendar",
  startsAt,
  endsAt,
  done: false,
  ...extra,
});
// 2026-12-07 10:07 in New York
const day: DayLike = {
  asOf: "2026-12-07T15:07:00Z",
  tz: "America/New_York",
  items: [
    item("calc", "class", "2026-12-07T16:00:00Z", "2026-12-07T16:50:00Z"), // 11:00 to 11:50
    item("shift", "shift", "2026-12-07T22:00:00Z", "2026-12-08T02:00:00Z"), // 5 PM to 9 PM
    item("lab", "assignment", "2026-12-08T04:59:00Z", null), // 11:59 PM
    item("chem", "class", "2026-12-08T14:00:00Z", "2026-12-08T15:00:00Z"), // tomorrow 9 AM
  ],
};

describe("the widget's pictures: moments", () => {
  it("start at now rounded down to 15 minutes, add each item's start, then every 30 minutes to midnight, 48 at most", () => {
    const m = frameMinutes(day);
    expect(m[0]).toBe(10 * 60); // 10:07 -> 10:00
    expect(m).toContain(11 * 60); // the class starts
    expect(m).toContain(17 * 60); // the shift starts
    expect(m).toContain(10 * 60 + 30);
    expect(m.every((x) => x >= 600 && x < 1440)).toBe(true);
    expect(m).toEqual([...m].sort((a, b) => a - b));
    expect(new Set(m).size).toBe(m.length);
    expect(m.length).toBeLessThanOrEqual(MAX_FRAMES_PER_SET);
    expect(frameMinutes({ ...day, asOf: "2026-12-07T05:10:00Z" }).length).toBeLessThanOrEqual(MAX_FRAMES_PER_SET); // from 12:10 AM
  });
  it("makes safe, unique names the phone accepts, and the instant of each moment in the person's zone", () => {
    expect(frameName("small", "wheel", 11 * 60 + 5)).toBe("small-wheel-1105.png");
    expect(iconName("briefcase", true)).toBe("icon-briefcase-white.png");
    for (const n of [frameName("large", "line", 0), iconName("cap", false)]) expect(n).toMatch(/^[A-Za-z0-9._-]{1,80}$/);
    expect(frameInstant(day, 11 * 60)).toBe("2026-12-07T16:00:00.000Z");
  });
  it("draws the nearest moments for every size and face before the later ones", () => {
    const jobs = frameJobs([600, 630]);
    expect(jobs).toHaveLength(12);
    expect(jobs.slice(0, 6).every((j) => j.minute === 600)).toBe(true);
    expect(new Set(jobs.map((j) => `${j.size}-${j.face}`)).size).toBe(6);
  });
  it("stops at the weight limit, keeping the earlier ones", () => {
    expect(withinBudget([{ bytes: 4 }, { bytes: 4 }, { bytes: 4 }], 9)).toEqual([{ bytes: 4 }, { bytes: 4 }]);
  });
  it("has a size for each widget", () => {
    expect(Object.keys(FRAME_POINTS).sort()).toEqual(["large", "medium", "small"]);
  });
});

describe("the clock data the engine reads", () => {
  it("is the widget's own day in minutes from the start of today, nothing added", () => {
    const d = clockDataFromDay(day);
    expect(d.today).toBe("2026-12-07");
    expect(d.days).toHaveLength(7);
    expect(d.items.map((i) => [i.id, i.start, i.end, i.kind, i.cat])).toEqual([
      ["calc", 660, 710, "block", "class"],
      ["shift", 1020, 1260, "block", "work"],
      ["lab", 1439, null, "due", "due"],
      ["chem", 1440 + 540, 1440 + 600, "block", "class"],
    ]);
    expect(d.steps).toBeNull();
    expect(d.spentTodayCents).toBeNull(); // no money, no health on a home screen
    expect(JSON.stringify(d)).not.toMatch(/amount|health|location/i);
  });
});

describe("the pixel icons the widget names", () => {
  it("are the app's own, found by name and by emoji", () => {
    expect(pixelKey("💼")).toBe("briefcase");
    expect(pixelKey("🗓️")).toBe("calendar");
    expect(pixelKey("🦖")).toBeNull();
    expect(pixelPathsOfKey("briefcase")?.length).toBeGreaterThan(0);
    expect(pixelPathsOfKey("nope")).toBeNull();
  });
});

describe("the Live Activity", () => {
  const now = Date.parse("2026-12-07T15:50:00Z");
  const items = day.items;
  it("starts for a class or shift that is on, or starts within 15 minutes, and for nothing else", () => {
    expect(liveCandidate(items, Date.parse("2026-12-07T15:44:00Z"))).toBeNull(); // 16 minutes before
    expect(liveCandidate(items, Date.parse("2026-12-07T15:46:00Z"))?.id).toBe("calc");
    expect(liveCandidate(items, Date.parse("2026-12-07T16:30:00Z"))?.id).toBe("calc");
    expect(liveCandidate(items, Date.parse("2026-12-07T16:50:00Z"))).toBeNull(); // it ended
    expect(liveCandidate(items, Date.parse("2026-12-07T22:10:00Z"))?.id).toBe("shift");
    expect(liveCandidate([item("lab", "assignment", "2026-12-07T15:55:00Z", "2026-12-07T16:55:00Z")], now)).toBeNull(); // not a class or shift
    expect(liveCandidate([item("c", "class", "2026-12-07T15:55:00Z", "2026-12-07T16:55:00Z", { done: true })], now)).toBeNull();
    expect(liveCandidate([item("c", "class", "2026-12-07T15:55:00Z", null)], now)).toBeNull(); // no end, no bar
  });
  it("says the end moment in the skyling's words", () => {
    expect(endMoment("shift")).toBe("Shift done! Tap to catch your star");
    expect(endMoment("class")).toBe("Class done! Tap to catch your star");
  });
});
