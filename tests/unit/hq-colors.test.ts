import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Headquarters' own colours (src/hq/ui/hq.css), measured like the clouds (WCAG 2.x): words 4.5:1 on what they sit on,
// in light and dark. The team's glass bubbles are measured as the glass over the page in each theme.
const css = readFileSync("src/hq/ui/hq.css", "utf8");
const v = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"));
  if (!m) throw new Error(`--${name} is missing from hq.css`);
  return m[1];
};
const over = (rgba: [number, number, number, number], bg: string) =>
  "#" +
  rgba
    .slice(0, 3)
    .map((c, i) =>
      Math.round(c * rgba[3] + parseInt(bg.slice(1 + 2 * i, 3 + 2 * i), 16) * (1 - rgba[3]))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

describe("HQ colours", () => {
  it("his own bubbles, the ask card and the Talk button read at 4.5:1", () => {
    const ink = v("hq-ink");
    expect(ratio(ink, v("hq-mine"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(ink, v("hq-ask"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(ink, v("hq-talk-a"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(ink, v("hq-talk-b"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#4a5a78", v("hq-ask"))).toBeGreaterThanOrEqual(4.5);
  });
  it("white words on the main buttons and the Room dot read at 4.5:1", () => {
    expect(ratio("#ffffff", "#1f3b73")).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#ffffff", v("hq-badge"))).toBeGreaterThanOrEqual(4.5);
  });
  it("the team's glass bubbles read at 4.5:1 by day and at night", () => {
    // light: white glass at 0.72 over the page (#f3f6fa), words #0f1a2a; dark: glass rgb(42 62 98 / 0.62) over #152643, words #eef3fb
    expect(ratio("#0f1a2a", over([255, 255, 255, 0.72], "#f3f6fa"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#eef3fb", over([42, 62, 98, 0.62], "#152643"))).toBeGreaterThanOrEqual(4.5);
    // the quiet words (lengths, times) too
    expect(ratio("#5f6b7d", over([255, 255, 255, 0.72], "#f3f6fa"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#a1aec2", over([42, 62, 98, 0.62], "#152643"))).toBeGreaterThanOrEqual(4.5);
  });
});
