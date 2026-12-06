/**
 * Goals as a climb (owner's yes, 2026-12-06, picture 4): a path from the horizon up to a flag on a cloud, gold where the skyling
 * has been and dots for what is left. Pure: the curve, where the skyling stands for a real share done, and the small straight
 * path of every other goal. The share comes from the person's own record; nothing is guessed.
 */

/** The curve is drawn on a phone's width and stretched to whatever the page has; positions are shares of the width. */
const REF_W = 390;
/** The skyling can reach the end of the path; the cloud with the flag starts just past it, so it never stands on the number. */
export const MAX_SHARE = 1;
/** Where the cloud starts, past the path's end, in rem so it grows with the text size as the skyling does: half its 3 rem plus a little air. */
export const CLOUD_GAP_REM = 1.75;
/** Where the path ends, as a share of the width. The 96 px cloud starts CLOUD_GAP past it and still fits at a 375 px phone. */
export const END_X = 0.6;
export const START_X = 0.1;

export type Pt = { x: number; y: number };

/** The curve for a sky of height `h`: it starts low on the left, flattens, then rises to the cloud. x is a share of the width, y is px. */
export function climbCurve(h: number): [Pt, Pt, Pt] {
  return [
    { x: START_X, y: h - 4 },
    { x: 0.45, y: h - 4 },
    { x: END_X, y: Math.round(h * 0.42) },
  ];
}

const at = (c: [Pt, Pt, Pt], t: number): Pt => {
  const u = 1 - t;
  return { x: u * u * c[0].x + 2 * u * t * c[1].x + t * t * c[2].x, y: u * u * c[0].y + 2 * u * t * c[1].y + t * t * c[2].y };
};

/** The curve parameter that is `share` of the way along its length (measured at a phone's width, so every width agrees). */
export function paramAt(c: [Pt, Pt, Pt], share: number): number {
  const s = Math.min(1, Math.max(0, share));
  const STEPS = 200;
  const lens = [0];
  let prev = at(c, 0);
  for (let i = 1; i <= STEPS; i++) {
    const p = at(c, i / STEPS);
    lens.push(lens[i - 1] + Math.hypot((p.x - prev.x) * REF_W, p.y - prev.y));
    prev = p;
  }
  const want = s * lens[STEPS];
  for (let i = 1; i <= STEPS; i++) {
    if (lens[i] >= want) {
      const span = lens[i] - lens[i - 1] || 1;
      return (i - 1 + (want - lens[i - 1]) / span) / STEPS;
    }
  }
  return 1;
}

/** Where the skyling stands for a share done (0 at the start, never past MAX_SHARE), and where gold ends and dots begin. */
export function standAt(c: [Pt, Pt, Pt], share: number): { t: number; at: Pt } {
  const t = paramAt(c, Math.min(MAX_SHARE, Math.max(0, share)));
  return { t, at: at(c, t) };
}

/** An SVG path along the curve from t=a to t=b, in a viewBox 1000 wide (x) and `h` tall (y in px). */
export function curvePath(c: [Pt, Pt, Pt], a: number, b: number): string {
  const pts: string[] = [];
  const n = Math.max(2, Math.ceil((b - a) / 0.02));
  for (let i = 0; i <= n; i++) {
    const p = at(c, a + ((b - a) * i) / n);
    pts.push(`${(p.x * 1000).toFixed(1)} ${p.y.toFixed(1)}`);
  }
  return `M${pts.join("L")}`;
}

/** A share done as 0 to 1: a goal with a number, a money goal's percent, or nothing known (null, drawn at the start). */
export function shareOf(done: number | null, total: number | null): number | null {
  if (done == null || total == null || total <= 0) return null;
  return Math.min(1, Math.max(0, done / total));
}
