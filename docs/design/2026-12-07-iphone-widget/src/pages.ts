import { writeFileSync, mkdirSync } from "fs";
import { skyling, icon16, icon12, skyCss, water, horizonLine, stars, CSS, min, SUN, skylingAt, type CompanionKey, type Pose } from "./lib";

const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const page = (title: string, sub: string, body: string, w: number) =>
  `<!doctype html><meta charset=utf-8><style>${CSS}</style><body style="width:${w}px"><div class=art><h1>${title}</h1><div class=sub>${sub}</div>${body}</div>`;
const T = (cls: string, size: number, text: string, extra = "") => `<div class="t ${cls}" style="font-size:${size}px;${extra}">${text}</div>`;

/* ---------- the walking band (a thin sky, a flat horizon, the skyling walks along it) ---------- */
function band(o: { w: number; minute: number; progress: number; key: CompanionKey; pose: Pose; start: string; end: string; endIcon: string; cell?: number }) {
  const cell = o.cell ?? 3;
  const skyH = 54, waterH = 16;
  const sw = 16 * cell;
  const x = 12 + (o.w - 24 - sw - 30) * o.progress;
  const wc = water(o.minute);
  const hl = horizonLine(o.minute);
  const mid = x + sw / 2;
  let dashes = "";
  for (let dx = mid; dx < o.w - 8; dx += 8) dashes += `<i style="position:absolute;left:${dx}px;top:${skyH}px;width:4px;height:2px;background:rgba(255,255,255,.7)"></i>`;
  return `<div style="position:relative;width:${o.w}px;height:${skyH + waterH}px;border-radius:12px;overflow:hidden" data-bg="${wc}">
    <div style="position:absolute;inset:0 0 ${waterH}px 0;background:${skyCss(o.minute)}">${stars(o.minute, o.w, skyH)}</div>
    <div style="position:absolute;left:0;width:${mid}px;top:${skyH}px;height:2px;background:#ffd77a"></div>
    <div style="position:absolute;left:0;right:0;top:${skyH + 2}px;bottom:0;background:${wc}"></div>
    ${dashes}
    <div style="position:absolute;right:10px;top:${skyH - 24}px">${icon12(o.endIcon, 24)}</div>
    <div style="position:absolute;left:${x}px;top:${skyH - 18 * cell}px">${skyling(o.key, o.pose, o.minute, cell, [4, 5, 16, 18], 0, false)}</div>
    <div class="t m" style="position:absolute;left:10px;top:${skyH + 3}px;font-size:11px">${o.start}</div>
    <div class="t m" style="position:absolute;right:10px;top:${skyH + 3}px;font-size:11px">${o.end}</div>
  </div>`;
}
const bandLabels = (..._a: unknown[]) => "";

/* ---------- Live Activity content ---------- */
const SHIFT = { title: "Target shift", full: "Target shift · off at 9:00 PM", icon: "💼", key: "ray" as CompanionKey, pose: "sip" as Pose, minute: min(14, 30), progress: (14.5 - 13) / 8, start: "1 PM", end: "9 PM", off: "Off at 9:00 PM", compact: "Off 9 PM", l1: "Then: Lab report due 11:59 PM", l2: "2 h 59 min free after work", endIcon: "🏁" };
const CLASS = { title: "Calculus", full: "Calculus until 10:50 AM", icon: "📚", key: "ray" as CompanionKey, pose: "read" as Pose, minute: min(10, 20), progress: 20 / 50, start: "10:00 AM", end: "10:50 AM", off: "Until 10:50 AM", compact: "Til 10:50", l1: "Next: Chemistry at 11:30 AM", l2: "40 min between classes", endIcon: "🏁" };
type LA = typeof SHIFT;

function lockBanner(a: LA, headline: string, w = 371) {
  const bg = "#1b2c4c";
  const bw = w - 28;
  return `<div data-bg="${bg}" style="width:${w}px;border-radius:24px;background:${bg};padding:12px 14px;box-shadow:0 6px 24px rgba(0,0,0,.3)">
    <div class="flex ac" style="gap:8px;height:22px">${icon12(a.icon, 24)}${T("w b", 15, headline, `max-width:${bw - 40}px`)}</div>
    <div style="height:4px"></div>
    ${band({ w: bw, minute: a.minute, progress: a.progress, key: a.key, pose: a.pose, start: a.start, end: a.end, endIcon: a.endIcon })}
    ${bandLabels(bw, a.start, a.end, a.minute)}
    <div style="height:5px"></div>
    ${T("w sb", 13, a.l1)}<div style="height:3px"></div>${T("m", 13, a.l2)}
  </div>`;
}
function doneBanner(w = 371) {
  const bg = "#1b2c4c";
  return `<div data-bg="${bg}" style="width:${w}px;border-radius:24px;background:${bg};padding:14px;box-shadow:0 6px 24px rgba(0,0,0,.3);display:flex;gap:14px;align-items:center">
    <div style="position:relative;width:96px;height:96px;border-radius:16px;overflow:hidden;background:${skyCss(min(21, 5))};flex:none">${stars(min(21, 5), 96, 96)}
      <div style="position:absolute;left:24px;top:2px">${icon16("star", 48)}</div>
      <div style="position:absolute;left:16px;top:44px">${skyling("moon", "stretch", min(21, 5), 4, [4, 8, 16, 14], 0, false)}</div></div>
    <div class="col" style="gap:5px;min-width:0">
      ${T("w b", 20, "Shift done!")}
      ${T("m", 13, "Target shift is over. Nice work.")}
      <div data-bg="#ffd77a" style="margin-top:4px;background:#ffd77a;border-radius:14px;padding:6px 12px;width:max-content">${T("", 13, "Tap to catch your star", "color:#262320;font-weight:700")}</div>
    </div></div>`;
}

/* ---------- Dynamic Island ---------- */
const island = (inner: string, w: number, h: number, r: number, extra = "") =>
  `<div data-bg="#000" style="width:${w}px;height:${h}px;border-radius:${r}px;background:#000;position:relative;${extra}">${inner}</div>`;
let CLOCK = "2:30";
function phoneTop(inner: string, h: number) {
  return `<div class="wall" style="width:393px;height:${h}px;border-radius:40px 40px 0 0;position:relative;overflow:hidden">
    ${T("w sb", 15, CLOCK, "position:absolute;left:44px;top:19px")}${T("w sb", 13, "100%", "position:absolute;right:30px;top:19px")}
    <div style="position:absolute;left:0;right:0;top:11px;display:flex;justify-content:center">${inner}</div></div>`;
}
const compact = (a: LA) =>
  island(
    `<div class="flex ac" style="position:absolute;left:0;top:0;width:52.33px;height:36.67px;justify-content:center">${skyling(a.key, a.pose, a.minute, 1.5, [2, 3, 20, 21], 0, false)}</div>
     <div class="flex ac" style="position:absolute;right:0;top:0;width:52.33px;height:36.67px;justify-content:center">${T("w b", 11, a.compact, "overflow:visible")}</div>`,
    126, 36.67, 18.3,
  );
const minimal = (a: LA) => island(`<div class="flex ac" style="height:36.67px;justify-content:center">${skyling(a.key, a.pose, a.minute, 1.5, [2, 3, 20, 21], 0, false)}</div>`, 36.67, 36.67, 18.3);
function expanded(a: LA, headline: string) {
  const bw = 371 - 32;
  return island(
    `<div class="flex ac" style="position:absolute;left:16px;top:11px;height:37px;gap:6px">${skyling(a.key, a.pose, a.minute, 1.5, [2, 3, 20, 21], 0, false)}${T("w sb", 13, headline)}</div>
     <div class="flex ac" style="position:absolute;right:16px;top:11px;height:37px">${T("w b", 15, a.off)}</div>
     <div style="position:absolute;left:16px;top:52px">${band({ w: bw, minute: a.minute, progress: a.progress, key: a.key, pose: a.pose, start: a.start, end: a.end, endIcon: a.endIcon })}${bandLabels(bw, a.start, a.end, a.minute)}</div>
     <div style="position:absolute;left:16px;top:130px">${T("w sb", 13, a.l1 + ", " + a.l2.replace(" after work", ""), "max-width:339px")}</div>`,
    371, 156, 44,
  );
}
const stage = (label: string, el: string, note: string) => `<div><div class=tag>${label}</div>${el}<div class=cap>${note}</div></div>`;

function liveActivityPage(a: LA, headline: string, extraDone: boolean) {
  CLOCK = extraDone ? "2:30" : "10:20";
  const lock = `<div class="wall" style="width:393px;border-radius:40px;padding:40px 11px 24px;position:relative">
     ${T("m", 16, "Tuesday, December 8", "text-align:center")}${T("w b", 72, CLOCK, "text-align:center;line-height:1.05;margin-bottom:22px")}
     ${lockBanner(a, a.full)}${extraDone ? `<div style="height:12px"></div>${doneBanner()}` : ""}</div>`;
  return page(
    extraDone ? "Live Activity: a work shift" : "Live Activity: a class",
    extraDone
      ? "The skyling walks along a thin horizon from the shift's start to its end. Its place is how far through you are. No wheel, no arc, no countdown."
      : "Same Live Activity for a class. The skyling reads; the line after says what is next and how much room there is.",
    `<div class=row>
      ${stage("Lock Screen (371 x 154 pt, limit 160)", lock.replace("padding:40px 11px 24px", "padding:40px 11px 24px"), extraDone ? "Top: at 2:30 PM, during the shift. Below it: the end moment as it looks at 9:05 PM, until the star is caught." : "Same banner for a class, drawn in the morning sky.")}
      <div class="col" style="gap:22px">
        ${stage("Dynamic Island: compact (each side 52.33 x 36.67 pt)", phoneTop(compact(a), 62), "Skyling left, a clock time right. Never a countdown.")}
        ${stage("Dynamic Island: minimal (36.67 to 45 pt)", phoneTop(minimal(a), 62), "Just the skyling (shown when another Live Activity shares the island).")}
        ${stage("Dynamic Island: expanded (371 x 156 pt)", phoneTop(expanded(a, headline), 190), "The island is system black; the band keeps its own sky. The skyling and title sit beside the camera, the time on the other side.")}
        ${extraDone ? stage("Dynamic Island: the end moment", phoneTop(island(`<div class="flex ac" style="position:absolute;left:16px;top:6px;gap:8px;height:37px">${skyling("moon", "stretch", min(21, 5), 1.5, [2, 3, 20, 21], 0, false)}</div><div class="flex ac" style="position:absolute;right:16px;top:11px;height:37px">${T("g b", 15, "Shift done!")}</div><div style="position:absolute;left:16px;top:62px;display:flex;gap:10px;align-items:center">${icon16("star", 32)}${T("w sb", 15, "Tap to catch your star")}</div>`, 371, 108, 44), 120), "The end moment in the island: Shift done, and one tap to the star.") : ""}
      </div></div>`,
    940,
  );
}
if (process.argv[3] !== "skip") {
  writeFileSync(`${OUT}/01-live-activity-shift.html`, liveActivityPage(SHIFT, "Target shift", true));
  writeFileSync(`${OUT}/02-live-activity-class.html`, liveActivityPage(CLASS, "Calculus", false));
}
export { page, T, band, bandLabels, stage, doneBanner };
