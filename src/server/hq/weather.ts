import type { HqRole } from "../db/schema";

/**
 * How the business looks this morning, as weather (owner, 2026-12-01: "the sky reads the business"). A pure function of
 * real records HQ already keeps: nothing is guessed and no AI is called.
 *
 * - storm: real trouble. Many hits on problems that are brand new, or the app's AI stopped at a company ceiling, or
 *   people failing to sign in (only when that is recorded; today it isn't, so it is never counted).
 * - cloudy: something to watch. The AI spend is at 80% of a ceiling or more, a new kind of error showed up today, or a
 *   decision has waited for him more than a day.
 * - clear: none of those.
 */
export type Weather = "clear" | "cloudy" | "storm";

export type WeatherInput = {
  /** Hits on error kinds first seen in the last 3 hours (their whole count falls inside the window, so it is exact). */
  recentErrorHits: number;
  /** Error kinds first seen today. */
  newErrorKindsToday: number;
  /** The app's AI is stopped at a company ceiling (month or day) right now. */
  aiPaused: boolean;
  /** The fullest company ceiling, 0 to 1 and beyond, or null when spend isn't measured (no prices set). */
  aiUsed: number | null;
  /** Hours the oldest card has waited for his answer; null when none waits. */
  oldestAskHours: number | null;
  /** Failed sign-ins in the last hours, or null when HQ doesn't record them (never a made-up 0). */
  signInFailures: number | null;
};

/** What each line of the rule is set to. */
export const WEATHER_LIMITS = { stormErrorHits: 20, stormSignInFailures: 20, cloudyAiUsed: 0.8, cloudyAskHours: 24 } as const;

export type WeatherReason = {
  code: "errors_many" | "ai_paused" | "sign_in" | "ai_high" | "errors_new" | "ask_waiting";
  /** Plain words for the sentence, from the facts. */
  text: string;
  /** Who owns it: a head, or him. */
  who: HqRole | "you";
};
export type BusinessWeather = { weather: Weather; reasons: WeatherReason[] };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function businessWeather(i: WeatherInput): BusinessWeather {
  const storm: WeatherReason[] = [];
  if (i.recentErrorHits >= WEATHER_LIMITS.stormErrorHits)
    storm.push({ code: "errors_many", text: `${i.recentErrorHits} errors from new problems in the last 3 hours`, who: "developer" });
  if (i.aiPaused) storm.push({ code: "ai_paused", text: "the app's AI has stopped at its spending limit", who: "finance" });
  if (i.signInFailures != null && i.signInFailures >= WEATHER_LIMITS.stormSignInFailures)
    storm.push({ code: "sign_in", text: `${i.signInFailures} failed sign-ins in the last hours`, who: "developer" });
  if (storm.length) return { weather: "storm", reasons: storm };

  const watch: WeatherReason[] = [];
  if (i.aiUsed != null && i.aiUsed >= WEATHER_LIMITS.cloudyAiUsed)
    watch.push({ code: "ai_high", text: `the AI spend is at ${Math.floor(i.aiUsed * 100)}% of its limit`, who: "finance" });
  if (i.newErrorKindsToday > 0)
    watch.push({ code: "errors_new", text: `${plural(i.newErrorKindsToday, "new kind of error", "new kinds of error")} showed up today`, who: "developer" });
  if (i.oldestAskHours != null && i.oldestAskHours >= WEATHER_LIMITS.cloudyAskHours)
    watch.push({ code: "ask_waiting", text: "a decision has waited for you over a day", who: "you" });
  return { weather: watch.length ? "cloudy" : "clear", reasons: watch };
}

export const WEATHER_HEADLINE: Record<Weather, string> = { clear: "Clear skies.", cloudy: "A bit cloudy.", storm: "Storm." };

/** The facts the one sentence under the headline is made of. */
export type WeatherFacts = {
  joinedSinceYesterday: number;
  needsCount: number;
  /** Heads working right now, so "who is on it" is true. */
  working: HqRole[];
  /** Their titles for the sentence. */
  titleOf: (role: HqRole) => string;
};

export type Piece = { text: string; strong?: boolean };

/** The sentence as pieces (the strong ones are bold), built only from the facts. */
export function weatherSentence(w: BusinessWeather, f: WeatherFacts): Piece[] {
  const out: Piece[] = [];
  const say = (text: string, strong = false) => out.push({ text, strong });
  if (w.weather !== "clear") {
    for (const r of w.reasons) {
      const cap = r.text.charAt(0).toUpperCase() + r.text.slice(1);
      say(cap, true);
      if (r.who === "you") say(". ");
      else say(f.working.includes(r.who) ? `. ${f.titleOf(r.who)} is on it. ` : `. Nobody is on it yet. `);
    }
  } else {
    say(
      f.joinedSinceYesterday > 0 ? `${plural(f.joinedSinceYesterday, "person", "people")} joined the waitlist` : "No one new on the waitlist",
      f.joinedSinceYesterday > 0,
    );
    say(" since yesterday. The app ran clean. ");
  }
  if (w.weather !== "clear" && f.joinedSinceYesterday > 0) say(`${plural(f.joinedSinceYesterday, "person", "people")} joined the waitlist since yesterday. `);
  if (f.needsCount === 0) say("Nothing needs you.");
  else {
    say(f.needsCount === 1 ? "One thing needs you" : `${f.needsCount} things need you`, true);
    say(".");
  }
  return out;
}
