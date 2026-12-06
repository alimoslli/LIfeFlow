import { describe, expect, it } from "vitest";
import { skyWash, type RGB } from "@/lib/sky";

/**
 * Money's "no boxes" look (owner's yes, 2026-12-06) puts words straight on the page's sky. Measured, not eyed: the text colour
 * (--text) and the secondary one (--ms-2, the page's secondary colour) against the sky wash at every minute of the day, for four sunrise and sunset
 * pairs, at the wash's top, its middle and where it fades into the page, and again under the water tint and the warm glow
 * (at their strongest). WCAG 2.x, 4.5:1. If you change the colours in money-sky.css or globals.css, change them here too.
 */
const THEMES = {
  light: {
    dark: false,
    scene: [243, 246, 250] as RGB,
    text: [15, 26, 42] as RGB,
    text2: [38, 51, 74] as RGB,
    water: [36, 104, 196] as RGB,
    waterAlpha: 0.14,
    glow: 0.5,
  },
  dark: {
    dark: true,
    scene: [21, 38, 67] as RGB,
    text: [238, 243, 251] as RGB,
    text2: [241, 245, 252] as RGB,
    water: [10, 22, 48] as RGB,
    waterAlpha: 0.45,
    glow: 0.05,
  },
};
const GLOW: RGB = [255, 206, 140];
const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (c: RGB) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const over = (top: RGB, bottom: RGB, alpha: number): RGB => [0, 1, 2].map((i) => top[i] * alpha + bottom[i] * (1 - alpha)) as RGB;
const parse = (s: string) => s.match(/\d+/g)!.slice(0, 3).map(Number) as RGB;

const PAIRS: [number, number][] = [
  [360, 1080],
  [300, 1230],
  [450, 990],
  [420, 1020],
];

describe("Money's words on the page sky (measured)", () => {
  for (const [name, t] of Object.entries(THEMES)) {
    it(`${name}: text and secondary text reach 4.5:1 at every stop, under the water tint and the glow`, () => {
      let worst = 99;
      for (const [rise, set] of PAIRS)
        for (let minute = 0; minute < 1440; minute += 10) {
          const w = skyWash(minute, rise, set, t.dark);
          const a = parse(w.a);
          const b = parse(w.b);
          // the wash runs a at 0%, b at 45%, then fades to the page by 100%
          const stops: RGB[] = [a, over(a, b, 0.5), b, over(b, t.scene, 0.5), over(b, t.scene, 0.25), t.scene];
          for (const bg of stops) {
            for (const surface of [bg, over(t.water, bg, t.waterAlpha), over(GLOW, bg, t.glow)])
              for (const ink of [t.text, t.text2]) {
                const r = ratio(ink, surface);
                worst = Math.min(worst, r);
                expect(r, `${name} ${rise}/${set} @${minute}`).toBeGreaterThanOrEqual(4.5);
              }
          }
        }
      expect(worst).toBeGreaterThanOrEqual(4.5);
    });
  }
});
