// Shared drawing helpers for the iPhone widget concept pictures. Uses the app's real code for pixels, colours and sun times.
import { pixels, type Pose } from "@/components/day-clock/companion";
import { COMPANIONS, skylingAt, type CompanionKey } from "@/lib/companions";
import { skyAt, darkness, css, mix, type RGB } from "@/lib/sky";
import { sunTimes } from "@/lib/day-clock";
import { pixelPaths } from "@/components/day-clock/pixel-icons";
import { COLOR, PIXEL_PALETTE } from "@/components/pixel/art";

export const TZ = "America/New_York";
export const DATE = "2026-12-08"; // a Tuesday
export const SUN = sunTimes(DATE, TZ);
export const min = (h: number, m = 0) => h * 60 + m;
export const info = (k: CompanionKey) => COMPANIONS.find((c) => c.key === k)!;
export { skylingAt, skyAt, darkness, css, mix, pixels };
export type { Pose, CompanionKey, RGB };

export function isNight(minute: number, key: CompanionKey) {
  const dark = darkness(minute, SUN.rise, SUN.set) > 0.5;
  return key === "star" || key === "moon" ? dark : dark;
}

/** A skyling as crisp SVG rects. crop = [x, y, w, h] in grid cells; cell = points per grid cell. */
export function skyling(key: CompanionKey, pose: Pose, minute: number, cell: number, crop: [number, number, number, number] = [0, 3, 24, 21], frame = 0, shadow = true, forceNight?: boolean) {
  const night = forceNight ?? isNight(minute, key);
  const px = pixels(info(key), pose, frame, night);
  const [cx, cy, cw, ch] = crop;
  const rects = px
    .filter(([x, y, c]) => x >= cx && x < cx + cw && y >= cy && y < cy + ch && (shadow || !c.startsWith("rgba")))
    .map(([x, y, c]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`)
    .join("");
  return `<svg width="${cw * cell}" height="${ch * cell}" viewBox="${cx} ${cy} ${cw} ${ch}" shape-rendering="crispEdges" style="display:block;flex:none">${rects}</svg>`;
}

/** The app's 16 x 16 chrome icon (art.ts COLOR) at a whole-multiple size in points. */
export function icon16(name: keyof typeof COLOR, pt = 16) {
  const rows = COLOR[name] as readonly string[];
  let d = new Map<string, string>();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      const f = PIXEL_PALETTE[ch];
      d.set(f, (d.get(f) ?? "") + `M${x} ${y}h1v1h-1z`);
    }
  });
  return `<svg width="${pt}" height="${pt}" viewBox="0 0 16 16" shape-rendering="crispEdges" style="display:block;flex:none">${[...d].map(([f, p]) => `<path fill="${f}" d="${p}"/>`).join("")}</svg>`;
}
/** The day clock's 12 x 12 icon by emoji key. */
export function icon12(emoji: string, pt = 24) {
  const p = pixelPaths(emoji)!;
  return `<svg width="${pt}" height="${pt}" viewBox="0 0 12 12" shape-rendering="crispEdges" style="display:block;flex:none">${p.map((x) => `<path fill="${x.fill}" d="${x.d}"/>`).join("")}</svg>`;
}

export const skyCss = (minute: number) => {
  const [t, m, h] = skyAt(minute, SUN.rise, SUN.set);
  return `linear-gradient(180deg, ${css(t)} 0%, ${css(m)} 55%, ${css(h)} 100%)`;
};
/** The solid colour words sit on: the sky's top deepened until white reads on it. */
export const water = (minute: number) => {
  const [t] = skyAt(minute, SUN.rise, SUN.set);
  const c = mix(t, [12, 24, 48], 0.6);
  return `rgb(${c.map((v) => Math.round(v)).join(",")})`;
};
export const horizonLine = (minute: number) => {
  const [, , h] = skyAt(minute, SUN.rise, SUN.set);
  return css(mix(h, [255, 255, 255], 0.35));
};
const dots = (n: number, w: number, h: number) => {
  let s = 7;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: n }, () => `<i style="position:absolute;left:${Math.round(r() * w)}px;top:${Math.round(r() * h)}px;width:2px;height:2px;background:#fff;opacity:${0.5 + r() * 0.5}"></i>`).join("");
};
export const stars = (minute: number, w: number, h: number) => (darkness(minute, SUN.rise, SUN.set) > 0.5 ? dots(Math.round(w / 14), w, h * 0.7) : "");

export const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Inter,system-ui,sans-serif;background:#eef1f6;color:#1b2c4c;-webkit-font-smoothing:antialiased}
.art{padding:28px 32px 32px}
h1{font-size:22px;font-weight:700;margin-bottom:4px}
.sub{font-size:14px;color:#46546e;margin-bottom:22px;max-width:760px;line-height:1.4}
.cap{font-size:13px;color:#32415c;margin:8px 2px 0;line-height:1.35;max-width:400px}
.cap b{color:#142451}
.row{display:flex;gap:28px;align-items:flex-start;flex-wrap:wrap;margin-bottom:26px}
.t{white-space:nowrap;overflow:hidden;text-overflow:clip;line-height:1.15}
.b{font-weight:700}.sb{font-weight:600}
.w{color:#fff}.m{color:#d3def0}.g{color:#ffd77a}
.px{image-rendering:pixelated}
.phone{position:relative;overflow:hidden;border-radius:40px;background:linear-gradient(160deg,#27406e,#3b3b6d 55%,#5a3d62)}
.wall{background:linear-gradient(170deg,#2d4a7c,#403d73 55%,#6a4468)}
.flex{display:flex}.col{display:flex;flex-direction:column}.ac{align-items:center}.jb{justify-content:space-between}
.tag{font-size:11px;font-weight:600;color:#46546e;text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px}
`;

import { MONO } from "@/components/pixel/art";
/** A one-colour pixel icon (art.ts MONO) in the given colour. */
export function mono(name: keyof typeof MONO, pt: number, color: string, flip = false) {
  const rows = MONO[name] as readonly string[];
  let d = "";
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== ".") d += `M${x} ${y}h1v1h-1z`; });
  return `<svg width="${pt}" height="${pt}" viewBox="0 0 16 16" shape-rendering="crispEdges" style="display:block;flex:none;${flip ? "transform:scaleX(-1)" : ""}"><path fill="${color}" d="${d}"/></svg>`;
}

/** A skyling cropped to its own pixels (shadow left out), so it can be centred exactly: returns the svg and its size in points. */
export function tight(key: CompanionKey, pose: Pose, minute: number, cell: number, rows: [number, number] = [0, 22], cols: [number, number] = [0, 23], frame = 0) {
  const px = pixels(info(key), pose, frame, isNight(minute, key), false).filter(([x, y, c]) => !c.startsWith("rgba") && y >= rows[0] && y <= rows[1] && x >= cols[0] && x <= cols[1]);
  const x0 = Math.min(...px.map((p) => p[0])), x1 = Math.max(...px.map((p) => p[0])), y0 = Math.min(...px.map((p) => p[1])), y1 = Math.max(...px.map((p) => p[1]));
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const rects = px.map(([x, y, c]) => `<rect x="${x - x0}" y="${y - y0}" width="1" height="1" fill="${c}"/>`).join("");
  return { svg: `<svg width="${w * cell}" height="${h * cell}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" style="display:block;flex:none">${rects}</svg>`, w: w * cell, h: h * cell };
}
