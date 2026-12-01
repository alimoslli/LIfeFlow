import { describe, expect, it } from "vitest";
import { agoLine, barHeights, goalSteps, repliesToHim } from "@/server/hq/home";
import { businessWeather, weatherSentence, WEATHER_HEADLINE, type WeatherInput } from "@/server/hq/weather";
import type { FeedItem, FeedMessage } from "@/server/services/hq-room-feed";

/* The sky reads the business (owner, 2026-12-01): real records in, clear, cloudy or storm out. */

const calm: WeatherInput = { recentErrorHits: 0, newErrorKindsToday: 0, aiPaused: false, aiUsed: 0.2, oldestAskHours: 2, signInFailures: null };
const titleOf = (r: string) => (r === "developer" ? "CTO" : r === "finance" ? "CFO" : r);

describe("businessWeather", () => {
  it("is clear when nothing is wrong, and clear when spend is not measured", () => {
    expect(businessWeather(calm)).toEqual({ weather: "clear", reasons: [] });
    expect(businessWeather({ ...calm, aiUsed: null, oldestAskHours: null }).weather).toBe("clear");
  });
  it("is cloudy for something to watch: spend at 80%, a new error kind today, a decision waiting over a day", () => {
    expect(businessWeather({ ...calm, aiUsed: 0.79 }).weather).toBe("clear");
    expect(businessWeather({ ...calm, aiUsed: 0.8 }).reasons.map((r) => r.code)).toEqual(["ai_high"]);
    expect(businessWeather({ ...calm, newErrorKindsToday: 1 }).reasons.map((r) => r.code)).toEqual(["errors_new"]);
    expect(businessWeather({ ...calm, oldestAskHours: 23.9 }).weather).toBe("clear");
    const w = businessWeather({ ...calm, oldestAskHours: 24 });
    expect(w.weather).toBe("cloudy");
    expect(w.reasons[0].who).toBe("you");
  });
  it("is a storm for real trouble, and trouble beats something to watch", () => {
    expect(businessWeather({ ...calm, recentErrorHits: 20 }).weather).toBe("storm");
    expect(businessWeather({ ...calm, recentErrorHits: 19 }).weather).toBe("clear");
    expect(businessWeather({ ...calm, aiPaused: true, newErrorKindsToday: 3 })).toMatchObject({
      weather: "storm",
      reasons: [{ code: "ai_paused", who: "finance" }],
    });
    expect(businessWeather({ ...calm, signInFailures: 20 }).weather).toBe("storm");
  });
  it("never counts sign-in failures it doesn't record", () => {
    expect(businessWeather({ ...calm, signInFailures: null }).weather).toBe("clear");
  });
});

describe("weatherSentence", () => {
  const f = { joinedSinceYesterday: 4, needsCount: 1, working: [] as never[], titleOf: titleOf as never };
  const text = (p: { text: string }[]) => p.map((x) => x.text).join("");
  it("clear: the waitlist joins, the app, how many need him", () => {
    expect(WEATHER_HEADLINE.clear).toBe("Clear skies.");
    expect(text(weatherSentence(businessWeather(calm), f))).toBe("4 people joined the waitlist since yesterday. The app ran clean. One thing needs you.");
    expect(text(weatherSentence(businessWeather(calm), { ...f, joinedSinceYesterday: 1, needsCount: 0 }))).toBe(
      "1 person joined the waitlist since yesterday. The app ran clean. Nothing needs you.",
    );
    expect(text(weatherSentence(businessWeather(calm), { ...f, joinedSinceYesterday: 0, needsCount: 3 }))).toContain(
      "No one new on the waitlist since yesterday.",
    );
  });
  it("cloudy and storm: what it is and who is on it, only true", () => {
    const storm = businessWeather({ ...calm, aiPaused: true });
    expect(text(weatherSentence(storm, { ...f, working: ["finance"] }))).toContain("The app's AI has stopped at its spending limit. CFO is on it.");
    expect(text(weatherSentence(storm, f))).toContain("Nobody is on it yet.");
    const waiting = businessWeather({ ...calm, oldestAskHours: 30 });
    expect(text(weatherSentence(waiting, f))).toContain("A decision has waited for you over a day.");
  });
});

const msg = (o: Partial<FeedMessage>): FeedMessage => ({
  type: "message",
  id: Math.random().toString(),
  from: "developer",
  body: "x",
  at: "2026-12-01T10:00:00.000Z",
  quote: null,
  receipt: null,
  to: null,
  level: null,
  toHead: null,
  brief: null,
  answered: false,
  pictureId: null,
  ...o,
});

describe("repliesToHim", () => {
  it("keeps the last two team messages that answer or are for him, never his own or chatter", () => {
    const items: FeedItem[] = [
      msg({ id: "a", body: "old reply", quote: { from: "owner", body: "q" } }),
      msg({ id: "b", from: "owner", body: "mine", quote: { from: "developer", body: "y" } }),
      msg({ id: "c", body: "chatter between heads" }),
      msg({ id: "d", from: "assistant", body: "heads up", level: "heads_up" }),
      msg({ id: "e", from: "marketing", body: "answer", quote: { from: "owner", body: "z" } }),
      { type: "checkin", id: "k", from: "qa", body: "all good", at: "2026-12-01T11:00:00.000Z" },
    ];
    expect(repliesToHim(items).map((m) => m.id)).toEqual(["d", "e"]);
    expect(repliesToHim([])).toEqual([]);
  });
});

describe("small helpers", () => {
  it("bars come only from real counts", () => {
    expect(barHeights([0, 2, 4])).toEqual([0, 0.5, 1]);
    expect(barHeights([0, 0])).toEqual([0, 0]);
  });
  it("says how long ago in plain words", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(agoLine("2026-12-01T11:50:00Z", now)).toBe("10 min ago");
    expect(agoLine("2026-12-01T09:00:00Z", now)).toBe("3h ago");
    expect(agoLine("2026-11-30T09:00:00Z", now)).toBe("yesterday");
  });
  it("the goal is steps up to 12, a meter beyond", () => {
    expect(goalSteps(4, 10)).toEqual({ steps: [true, true, true, true, false, false, false, false, false, false], fraction: 0.4 });
    expect(goalSteps(30, 20).steps).toBeNull();
    expect(goalSteps(99, 10).fraction).toBe(1);
  });
});
