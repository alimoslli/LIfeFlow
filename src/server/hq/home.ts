import type { FeedItem, FeedMessage } from "../services/hq-room-feed";
import { isBetweenLevel } from "./layer";

/**
 * Small pure helpers for HQ's new Home (owner, 2026-12-01). No records are read here and nothing is made up.
 */

/**
 * "Replies to you": the newest team messages in the room that answer him or are for him, oldest of the two first. Never his own
 * words, the system's, a held one (the feed never carries those) or a bare check-in. A message counts when it answers one of
 * his, or carries a level meant for him (a question, heads-up, understood or done; a hand-off or win between heads is not).
 */
export function repliesToHim(items: FeedItem[], max = 2): FeedMessage[] {
  const mine = items.filter(
    (i): i is FeedMessage =>
      i.type === "message" && i.from !== "owner" && i.from !== "system" && (i.quote?.from === "owner" || (i.level !== null && !isBetweenLevel(i.level))),
  );
  return mine.slice(-max);
}

/** Bars from real counts: heights 0 to 1 against the biggest day. A day with none is a hairline (0), never invented. */
export function barHeights(counts: number[]): number[] {
  const top = Math.max(...counts, 0);
  return counts.map((n) => (top > 0 ? n / top : 0));
}

/** "10 min ago", "2h ago", "Yesterday" from a real time. */
export function agoLine(at: Date | string, now: Date): string {
  const ms = now.getTime() - new Date(at).getTime();
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** The steps under the goal: one per unit up to 12; a bigger target is a plain meter (steps is then null). */
export function goalSteps(done: number, target: number): { steps: boolean[] | null; fraction: number } {
  const d = Math.max(0, Math.min(done, target));
  const fraction = target > 0 ? d / target : 0;
  return { steps: target > 0 && target <= 12 ? Array.from({ length: target }, (_, i) => i < d) : null, fraction };
}
