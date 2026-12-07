// Round 3: the widgets are framed around renders of the app's REAL day-clock engine (src/real/renders.mjs): the closed wheel and the open line.
import { writeFileSync, readFileSync } from "fs";
import { skyling, tight, icon16, icon12, mono, min, type CompanionKey, type Pose } from "./lib";
import { page, T, stage } from "./pages";
const OUT = process.argv[2];
const RD = "/tmp/claude-0/s/952659258577/scratchpad/real";
const MAN = JSON.parse(readFileSync(`${RD}/manifest.json`, "utf8")) as Record<string, { w: number; h: number; bg: string }>;

/* ---------- small helpers ---------- */
const abs = (l: number, t: number, html: string, x = "") => `<div style="position:absolute;left:${l}px;top:${t}px;${x}">${html}</div>`;
const lum = (hex: string) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ink = (bg: string) => (lum(bg) > 0.3 ? { t: "#0f1a2a", m: "#3a4659", dark: false } : { t: "#ffffff", m: "rgba(255,255,255,.88)", dark: true });
const tx = (size: number, text: string, o: { c: string; w?: number; x?: string }) => `<div class="t" style="font-size:${size}px;font-weight:${o.w ?? 400};color:${o.c};${o.x ?? ""}">${text}</div>`;
const hm = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const hs = (m: number) => hm(m).replace(":00", "");
const img = (name: string, w: number, h: number, x = "") => `<img src="file://${RD}/r-${name}.png" width="${w}" height="${h}" style="display:block;image-rendering:pixelated;${x}">`;
const R = 22; // one corner radius for every home widget
const wd = (w: number, h: number, bg: string, inner: string, r = R) => `<div data-wd data-bg="${bg}" style="position:relative;width:${w}px;height:${h}px;border-radius:${r}px;overflow:hidden;background:${bg};box-shadow:0 8px 22px rgba(0,0,0,.28)">${inner}</div>`;
const WP = (inner: string) => `<div class=wall style="padding:18px;border-radius:30px;display:inline-block">${inner}</div>`;
const glassBtn = (pt: number, hit: number, inner: string, dark: boolean) => `<div style="width:${pt}px;height:${pt}px;display:flex;align-items:center;justify-content:center"><div style="width:${pt}px;height:${pt}px;border-radius:${pt / 2}px;background:${dark ? "rgba(15,26,42,.55)" : "rgba(255,255,255,.62)"};display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.2)">${inner}</div></div>`;
const chev = (dir: "back" | "next", pt: number, color: string, dim = false) => `<div style="opacity:${dim ? 0.35 : 1}">${mono("back", pt, color, dir === "next")}</div>`;
const star = (pt: number) => icon16("star", pt);

/* ---------- 07 small: the real wheel and the real line, framed ---------- */
type SM = { r: string; name: string; sub: string; icon?: string; starChip?: boolean };
function small(o: SM) {
  const m = MAN[o.r], bg = m.bg, k = ink(bg), W = 158, H = 158, sky = m.h / 2;
  return wd(W, H, bg,
    abs(0, 0, img(o.r, W, sky)) +
    (o.starChip ? abs(W - 16 - 36, 8, glassBtn(36, 36, star(24), k.dark)) : "") +
    abs(16, sky + 8, tx(15, o.name, { c: k.t, w: 700, x: "width:130px" })) + abs(16, sky + 28, tx(11, o.sub, { c: k.m, x: "width:130px" })));
}
const S4 = [
  { r: "s-m1-wheel", name: "Calculus", sub: "10:00 AM · in 24 min" },
  { r: "s-m2-wheel", name: "Chemistry", sub: "11:30 AM · in 1 h 10 min" },
  { r: "s-m3-wheel", name: "Lab report", sub: "11:59 PM · in 2 h 54 min", starChip: true },
  { r: "s-m4-wheel", name: "Chem lab", sub: "9:00 AM tomorrow" },
];
const L4 = S4.map((s) => ({ ...s, r: s.r.replace("wheel", "line") }));
writeFileSync(`${OUT}/07-small-widget-round2.html`, page("Small home widget (158 x 158 pt): the app's own wheel and timeline",
  "Both faces are renders of the real engine (sky, wheel, sun path, stop icons, skyling), not drawings. Words sit on the surface under the horizon: the next thing in one bold line, its clock time and a soft \"in 24 min\". The star chip shows only while a star waits.",
  `<div class=row>${S4.map((s, i) => stage(["A: the wheel, 9:36 AM", "A: the wheel, in class 10:20 AM", "A: the wheel, 9:05 PM, a star waits", "A: the wheel, 11:45 PM"][i], WP(small(s)), "")).join("")}</div>
   <div class=row>${L4.map((s, i) => stage(["B: the timeline, 9:36 AM", "B: the timeline, 10:20 AM", "B: the timeline, 9:05 PM", "B: the timeline, 11:45 PM"][i], WP(small(s)), "")).join("")}</div>`, 1000));

/* ---------- 08 medium ---------- */
function medium(r: string, next: { name: string; time: string }, rows: { icon: string; name: string; time: string }[]) {
  const m = MAN[r], bg = m.bg, k = ink(bg), W = 338, H = 158;
  const rr = rows.map((s, i) => abs(156, 88 + i * 28, `<div style="display:flex;align-items:center;gap:8px;width:166px;height:24px">${icon12(s.icon, 24)}<div style="flex:1;min-width:0">${tx(13, s.name, { c: k.t, w: 600 })}</div>${tx(13, s.time, { c: k.m, x: "text-align:right;overflow:visible" })}</div>`)).join("");
  const [t, ap] = next.time.split(" ");
  return wd(W, H, bg, abs(0, 0, img(r, 140, 158)) + abs(156, 14, `<div style="display:flex;align-items:baseline;gap:6px;width:166px">${tx(13, "Next", { c: k.m })}${tx(17, next.name, { c: k.t, w: 700 })}</div>`) +
    abs(156, 38, `<div style="display:flex;align-items:baseline;gap:4px">${tx(28, t, { c: k.t, w: 700, x: "line-height:32px;letter-spacing:-.5px" })}${tx(17, ap, { c: k.m, w: 600 })}</div>`) + rr);
}
writeFileSync(`${OUT}/08-medium-widget.html`, page("Medium home widget (338 x 158 pt)", "The real wheel fills the left square edge to edge; on the right Next in big type and the next two stops as a short list.",
  `<div class=row>${stage("In class, 10:20 AM", WP(medium("m-day", { name: "Chemistry", time: "11:30 AM" }, [{ icon: "💼", name: "Shift", time: "1 PM" }, { icon: "📄", name: "Lab report", time: "11:59 PM" }])), "")}${stage("Night, 9:05 PM", WP(medium("m-night", { name: "Lab report", time: "11:59 PM" }, [{ icon: "🧪", name: "Chem lab", time: "Tue 9 AM" }, { icon: "📚", name: "Calculus", time: "Wed 10 AM" }])), "")}</div>`, 860));

/* ---------- 09 large ---------- */
const TODOS: [string, string][] = [["Email Prof. Lee", "Today"], ["Print lab report", "Today"], ["Return library book", "Wed"]];
function large(o: { r: string; next: string; tag: string; clash?: boolean; focus?: boolean; dimBack?: boolean; dimNext?: boolean }) {
  const m = MAN[o.r], bg = m.bg, k = ink(bg), W = 338, H = 354, sky = 176, dk = k.dark;
  const rows = TODOS.map(([a, b], i) => `<div style="height:44px;display:flex;align-items:center;position:relative">
     <div style="width:44px;height:44px;margin-left:-10px;display:flex;align-items:center;justify-content:center;flex:none"><div style="width:24px;height:24px;border-radius:12px;border:2px solid ${k.m}"></div></div>
     <div style="flex:1;min-width:0;margin-left:2px">${tx(17, a, { c: k.t })}</div>${tx(13, b, { c: k.m })}
     ${i < 2 ? `<div style="position:absolute;left:36px;right:0;bottom:0;height:1px;background:${dk ? "rgba(255,255,255,.2)" : "rgba(15,26,42,.15)"}"></div>` : ""}</div>`).join("");
  const clash = `${tx(17, "Study group overlaps your shift", { c: k.t, w: 700 })}<div style="height:3px"></div>${tx(13, "12:30 to 1:30 PM and 1:00 to 9:00 PM", { c: k.m })}
    <div data-bg="#f5a524" style="margin-top:12px;height:48px;border-radius:24px;background:#f5a524;display:flex;align-items:center;justify-content:center">${tx(17, "Fix it", { c: "#1a1a1a", w: 700 })}</div>`;
  return wd(W, H, bg,
    abs(0, 0, img(o.r, W, sky)) +
    abs(W - 16 - 40, 16, glassBtn(40, 44, tight("ray", "talk", min(12), 2, [6, 17], [4, 19]).svg, dk)) +
    abs(16, 112, glassBtn(40, 44, chev("back", 24, k.t, o.dimBack), dk)) + abs(W - 16 - 40, 112, glassBtn(40, 44, chev("next", 24, k.t, o.dimNext), dk)) +
    (o.clash ? "" : abs(16, sky + 6, `<div style="display:flex;align-items:baseline;gap:8px;width:306px">${tx(13, o.tag, { c: k.m, w: 600 })}${tx(17, o.next.replace(/ (\d.*)$/, ""), { c: k.t, w: 700 })}${tx(17, o.next.match(/ (\d.*)$/)![1], { c: k.t })}</div>`)) +
    abs(16, sky + (o.clash ? 12 : 30), `<div style="width:306px">${o.clash ? clash : rows}</div>`));
}
const LN = "Target shift 1:00 PM";
writeFileSync(`${OUT}/09-large-widget-round2.html`, page("Large home widget (338 x 354 pt)", "The top is a render of the real closed wheel (the app's own sky, sun path, stop labels and skyling). Under it: Next, then a native list with round tick circles (44 x 44 pt targets, hairlines that start at the text). The round buttons are 44 pt targets: Talk (the skyling's face) and the two step arrows.",
  `<div class=row>${stage("A calm moment, 12:10 PM", WP(large({ r: "l-now", tag: "Next", next: LN, dimBack: false })), "")}${stage("A clash, 12:10 PM", WP(large({ r: "l-clash", tag: "Next", next: "Study group 12:30 PM", clash: true })), "The real skyling looks surprised at a clash. One capsule button: Fix it.")}</div>`, 860));

/* ---------- 11 and 12: flip and step ---------- */
const tapMark = `<div style="align-self:center;display:flex;flex-direction:column;align-items:center;gap:2px;color:#142451;font-weight:700;font-size:13px"><div style="width:52px;height:52px;border-radius:26px;border:2px solid #142451;display:flex;align-items:center;justify-content:center">tap</div><div style="font-size:18px">&#8596;</div></div>`;
function smallFace(r: string, name: string, sub: string, arrows = false, dimBack = false) {
  const bg = MAN[r].bg, k = ink(bg), W = 158, sky = 100, dk = k.dark;
  return wd(W, 158, bg, abs(0, 0, img(r, W, sky)) +
    (arrows ? abs(8, 56, glassBtn(32, 32, chev("back", 16, k.t, dimBack), dk)) + abs(W - 40, 56, glassBtn(32, 32, chev("next", 16, k.t), dk)) : "") +
    abs(16, sky + 8, tx(15, name, { c: k.t, w: 700, x: "width:130px" })) + abs(16, sky + 28, tx(11, sub, { c: k.m, x: "width:130px" })));
}
writeFileSync(`${OUT}/11-small-flip-and-step.html`, page("Small widget: flip and step (158 x 158 pt)",
  "Spinning or dragging isn't possible in an iPhone widget; flip and step are what Apple allows. Tap the wheel and it flips to the app's real timeline; tap again and it flips back. On the timeline face two small round arrows (32 pt) step to the previous or next stop: the real line turns to that stop and the words change to it.",
  `<div class=row style="align-items:center">${stage("Face 1: the wheel", WP(smallFace("s-now11-wheel", "Chemistry", "11:30 AM · in 30 min")), "The whole wheel is the tap target.")}${tapMark}${stage("Face 2: the timeline", WP(smallFace("s-now11-line", "Chemistry", "11:30 AM · in 30 min", true)), "")}</div>
   <div class=row>${stage("Step 0: now, 11:00 AM", WP(smallFace("s-now11-line", "Now", "11:00 AM", true)), "")}${stage("Step 1: the next stop", WP(smallFace("s-look-chem", "Chemistry", "11:30 AM", true)), "Forward: the line turns to Chemistry.")}${stage("Step 2: the stop after", WP(smallFace("s-look-shift", "Target shift", "1:00 PM", true)), "Forward again: the shift.")}</div>`, 1000));
writeFileSync(`${OUT}/12-large-flip-and-step.html`, page("Large widget: flip and step (338 x 354 pt)",
  "Spinning or dragging isn't possible in an iPhone widget; flip and step are what Apple allows. Tap the wheel to flip to the real timeline and tap again to flip back. The two round 44 pt arrows step to the previous or next stop, and the words show that stop.",
  `<div class=row style="align-items:center">${stage("Face 1: the wheel", WP(large({ r: "l-now", tag: "Next", next: LN })), "Tap the wheel.")}${tapMark}${stage("Face 2: the timeline", WP(large({ r: "l-line", tag: "Next", next: LN })), "The same list below, so ticking works on both faces.")}</div>
   <div class=row>${stage("Step 0: now", WP(large({ r: "l-now", tag: "Next", next: LN })), "")}${stage("Step 1: the next stop", WP(large({ r: "l-shift", tag: "Stop", next: LN })), "The wheel turns to the shift.")}${stage("Step 2: the stop after it", WP(large({ r: "l-lab", tag: "Stop", next: "Lab report 11:59 PM", dimNext: true })), "The lab report; forward dims at the end of the day.")}</div>`, 1330));

/* ---------- 06 Lock Screen accessory widgets (vibrant: white at three levels) ---------- */
const WH = (a: number) => `rgba(255,255,255,${a})`;
const P1 = WH(0.96), P2 = WH(0.78), P3 = WH(0.5);
const gray = (html: string) => `<div style="filter:grayscale(1) brightness(1.7) contrast(1.05);flex:none">${html}</div>`;
const ltx = (size: number, text: string, o: { c?: string; w?: number; x?: string } = {}) => tx(size, text, { c: o.c ?? P1, w: o.w, x: o.x });
type Stop = { m: number; icon: string; name: string; done?: boolean };
type Day = { now: number; key: CompanionKey; pose: Pose; stops: Stop[] };
const DAY: Day = { now: min(10, 20), key: "ray", pose: "read", stops: [{ m: min(10), icon: "📚", name: "Calculus", done: true }, { m: min(11, 30), icon: "🧪", name: "Chemistry" }, { m: min(13), icon: "💼", name: "Shift" }, { m: min(23, 59), icon: "📄", name: "Lab report" }] };
const NIGHT: Day = { now: min(21, 5), key: "moon", pose: "idle", stops: [{ m: min(13), icon: "💼", name: "Shift", done: true }, { m: min(23, 59), icon: "📄", name: "Lab report" }] };
const nextOf = (d: Day) => d.stops.find((s) => s.m > d.now)!;
const glass = (w: number, h: number, r: number, inner: string) => `<div data-wd style="position:relative;width:${w}px;height:${h}px;border-radius:${r}px;background:${WH(0.16)};flex:none">${inner}</div>`;
/** The face, centred by its own pixels (not its box), so it sits optically in the middle. */
const faceAt = (d: Day, cx: number, cy: number, cell: number) => { const f = tight(d.key, d.pose, d.now, cell, [6, 17], [4, 19]); return abs(cx - f.w / 2, cy - f.h / 2, gray(f.svg)); };

/** The app's closed wheel, simplified for a 72 pt circle: its arc with the stops as dots, the horizon with its colour dots (as white), the skyling on top. */
function miniWheel(d: Day, o: { skyCell: number; compact?: boolean }) {
  const cx = 36, r = o.compact ? 15 : 23, cy = o.compact ? 34 : 56, hy = cy + 3;
  const f = (m: number) => -100 + 200 * Math.max(0, Math.min(1, (m - 360) / 1080)); // degrees from the top, left to right
  const P = (a: number): [number, number] => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x1, y1] = P(-100), [x2, y2] = P(100), [xn, yn] = P(f(d.now));
  let g = `<path d="M${x1} ${y1}A${r} ${r} 0 1 1 ${x2} ${y2}" fill="none" stroke="${WH(0.3)}" stroke-width="3" stroke-linecap="round"/><path d="M${x1} ${y1}A${r} ${r} 0 ${f(d.now) + 100 > 180 ? 1 : 0} 1 ${xn} ${yn}" fill="none" stroke="${P1}" stroke-width="3" stroke-linecap="round"/>`;
  d.stops.forEach((s) => { const [x, y] = P(f(s.m)); g += `<circle cx="${x}" cy="${y}" r="2.5" fill="${s.m <= d.now ? P3 : P1}" ${s.m > d.now ? `stroke="rgba(0,0,0,.25)" stroke-width="1"` : ""}/>`; });
  g += `<line x1="8" y1="${hy}" x2="64" y2="${hy}" stroke="${WH(0.4)}" stroke-width="1"/>`;
  for (let i = 0; i < 7; i++) g += `<circle cx="${12 + i * 8}" cy="${hy + 3}" r="1" fill="${WH(0.45)}"/>`;
  return `<svg width="72" height="72" style="position:absolute;left:0;top:0">${g}</svg>` + faceAt(d, 36, o.compact ? 11 : 22, o.skyCell);
}
function circ(kind: 1 | 2 | 3, d: Day) {
  const nx = nextOf(d);
  if (kind === 1) return glass(72, 72, 36, miniWheel(d, { skyCell: 1 }));
  if (kind === 2) {
    const prev = [...d.stops].reverse().find((s) => s.m <= d.now)?.m ?? 360, fr = (d.now - prev) / (nx.m - prev);
    const c = 36, rr = 31, a = fr * 360, P = (deg: number): [number, number] => [c + rr * Math.sin((deg * Math.PI) / 180), c - rr * Math.cos((deg * Math.PI) / 180)];
    const [ex, ey] = P(a);
    const ring = `<svg width="72" height="72" style="position:absolute;left:0;top:0"><circle cx="${c}" cy="${c}" r="${rr}" fill="none" stroke="${WH(0.28)}" stroke-width="5"/><path d="M${c} ${c - rr}A${rr} ${rr} 0 ${a > 180 ? 1 : 0} 1 ${ex} ${ey}" fill="none" stroke="${P1}" stroke-width="5" stroke-linecap="round"/></svg>`;
    return glass(72, 72, 36, ring + abs(24, 14, gray(icon12(nx.icon, 24))) + `<div style="position:absolute;left:0;right:0;top:42px;display:flex;justify-content:center">${ltx(11, hm(nx.m).replace(" AM", "").replace(" PM", ""), { w: 600 })}</div>`);
  }
  const t = hm(nx.m).replace(" AM", "").replace(" PM", "");
  return glass(72, 72, 36, miniWheel(d, { skyCell: 1, compact: true }) + `<div style="position:absolute;left:0;right:0;top:46px;display:flex;justify-content:center">${ltx(16, t, { w: 700, x: "line-height:18px" })}</div>`);
}
/** The app's open line, simplified for a rectangle: a gentle hill, the stops on it, the skyling's face at now. Labels are centred under their dots. */
function miniLine(w: number, d: Day, hours: number) {
  const x0 = 6 + 12, span = w - x0 - 6, X = (m: number) => x0 + (span * (m - d.now)) / (hours * 60), Y = (x: number) => 20 - 3 * Math.sin((Math.PI * (x - 6)) / (w - 12));
  let path = ""; for (let x = 6; x <= w - 6; x += 2) path += `${x === 6 ? "M" : "L"}${x} ${Y(x).toFixed(2)}`;
  let g = `<svg width="${w}" height="26" style="position:absolute;left:0;top:0"><path d="${path}" fill="none" stroke="${WH(0.35)}" stroke-width="2" stroke-linecap="round"/><path d="${path.split("L").slice(0, 7).join("L")}" fill="none" stroke="${P1}" stroke-width="2" stroke-linecap="round"/>`;
  let lab = "";
  d.stops.filter((s) => s.m > d.now && s.m <= d.now + hours * 60).forEach((s) => { const x = X(s.m); g += `<circle cx="${x}" cy="${Y(x)}" r="3.5" fill="${P1}"/>`; lab += `<div class="t" style="position:absolute;left:${x}px;top:${Y(x) + 7}px;transform:translateX(-50%);font-size:11px;color:${P2}">${hs(s.m)}</div>`; });
  g += "</svg>";
  const f = tight(d.key, d.pose, d.now, 1, [6, 17], [4, 19]);
  return `<div style="position:relative;width:${w}px;height:42px">${g}${abs(x0 - f.w / 2, Y(x0) - f.h - 1, gray(f.svg))}${lab}</div>`;
}
function ringIcon(d: Day, nx: Stop) {
  const prev = [...d.stops].reverse().find((s) => s.m <= d.now)?.m ?? 360, fr = (d.now - prev) / (nx.m - prev), c = 22, rr = 19, a = fr * 360, ex = c + rr * Math.sin((a * Math.PI) / 180), ey = c - rr * Math.cos((a * Math.PI) / 180);
  return `<div style="position:absolute;left:112px;top:14px;width:44px;height:44px"><svg width="44" height="44" style="position:absolute;left:0;top:0"><circle cx="${c}" cy="${c}" r="${rr}" fill="none" stroke="${WH(0.28)}" stroke-width="4"/><path d="M${c} ${c - rr}A${rr} ${rr} 0 ${a > 180 ? 1 : 0} 1 ${ex} ${ey}" fill="none" stroke="${P1}" stroke-width="4" stroke-linecap="round"/></svg>${abs(10, 10, gray(icon12(nx.icon, 24)))}</div>`;
}
function rect(kind: 1 | 2 | 3, d: Day) {
  const nx = nextOf(d);
  if (kind === 1) return glass(160, 72, 20, abs(12, 8, `<div style="display:flex;align-items:baseline;gap:6px;white-space:nowrap">${ltx(14, nx.name, { w: 700 })}${ltx(14, hm(nx.m))}</div>`) + abs(12, 28, miniLine(136, d, 4)));
  if (kind === 2) {
    const [t, ap] = hm(nx.m).split(" "), after = d.stops.find((s) => s.m > nx.m);
    return glass(160, 72, 20, abs(12, 8, `<div style="display:flex;align-items:baseline;gap:3px">${ltx(28, t, { w: 700, x: "line-height:30px" })}${ltx(13, ap, { c: P2, w: 600 })}</div>`) + abs(12, 42, ltx(13, nx.name, { w: 600 })) + abs(12, 57, ltx(11, after ? `Then ${after.name} ${hs(after.m)}` : "Tomorrow 9 AM", { c: P2, x: "width:100px" })) +
      ringIcon(d, nx));
  }
  const a = d === NIGHT ? { name: "Target shift", s: min(13), e: min(21), now: min(19, 30) } : { name: "Calculus", s: min(10), e: min(10, 50), now: d.now }, f = (a.now - a.s) / (a.e - a.s), L = 136, c = 12 + L * f;
  const fc = tight(d.key, d.pose, a.now, 1, [6, 17], [4, 19]);
  return glass(160, 72, 20, abs(12, 8, ltx(14, a.name, { w: 700 })) + abs(12, 27, ltx(13, `until ${hm(a.e)}`, { c: P2 })) + `<div style="position:absolute;left:12px;top:58px;width:${L}px;height:3px;border-radius:2px;background:${WH(0.3)}"></div><div style="position:absolute;left:12px;top:58px;width:${c - 12}px;height:3px;border-radius:2px;background:${P1}"></div>` + abs(c - fc.w / 2, 59.5 - fc.h, gray(fc.svg)));
}
function inline(kind: 1 | 2 | 3, d: Day) {
  const nx = kind === 3 ? d.stops[d.stops.length - 1] : nextOf(d);
  const txt = kind === 1 ? `${nx.name} at ${hm(nx.m)}` : kind === 2 ? "Off at 9:00 PM" : `${nx.name} due ${hm(nx.m)}`;
  const lead = kind === 2 ? (() => { const f = tight(d.key, d.pose, d.now, 2, [6, 17], [4, 19]); return gray(f.svg); })() : gray(icon12(nx.icon, 24));
  return `<div data-wd class="flex ac" style="height:26px;gap:6px;white-space:nowrap">${lead}${ltx(14, txt, { w: 600 })}</div>`;
}
const photo = `background:radial-gradient(120% 30% at 30% 72%,rgba(255,190,140,.55),transparent 60%),linear-gradient(180deg,#1a3060 0%,#35467f 48%,#5b5a92 66%,#d98a7c 80%,#f1bd86 84%,#2b3858 84.2%,#1b2744 100%)`;
const dark = `background:linear-gradient(180deg,#152643 0%,#1a2e50 60%,#1e3150 100%)`;
const PH = "#5b5a92", DK = "#172a48";
function lock(wall: string, bgc: string, clock: string, inl: string, row: string) {
  return `<div data-bg="${bgc}" style="position:relative;width:393px;height:400px;border-radius:44px;overflow:hidden;${wall};padding-top:58px;display:flex;flex-direction:column;align-items:center">
    ${ltx(17, "Tuesday, December 8", { w: 600 })}<div style="height:6px"></div>${inl}${ltx(88, clock, { w: 700, x: "line-height:94px;letter-spacing:-2px;color:rgba(255,255,255,.92)" })}<div style="height:30px"></div><div class="flex" style="gap:8px">${row}</div></div>`;
}
const opts = (wall: string, bgc: string, d: Day) => `<div data-bg="${bgc}" style="${wall};background-size:100% 200%;background-position:top;border-radius:28px;padding:24px;width:560px;display:flex;flex-direction:column;gap:20px">
  <div class="flex" style="gap:20px;zoom:2">${circ(1, d)}${circ(2, d)}${circ(3, d)}</div>
  <div style="zoom:1.6;display:flex;flex-direction:column;gap:10px">${rect(1, d)}${rect(2, d)}${rect(3, d)}</div>
  <div style="zoom:1.5;display:flex;flex-direction:column;gap:6px">${inline(1, d)}${inline(2, d)}${inline(3, d)}</div></div>`;
writeFileSync(`${OUT}/06-lock-screen-round2.html`, page("Lock Screen widgets (vibrant, one tint)",
  "Circular 72 pt, rectangular 160 x 72 pt, inline 234 x 26 pt, drawn as iOS renders them: white at three opacities over the wallpaper. They are faithful simplifications of the app's own wheel and timeline: the same arc and horizon with its colour dots (as white), the stops as dots, the skyling at now, the gentle hill of the line.",
  `<div class=row>
    ${stage("Pairing 1: photo wallpaper, 10:20 AM in class", lock(photo, PH, "10:20", inline(1, DAY), rect(1, DAY) + circ(1, DAY) + circ(2, DAY)), "Inline next thing, a rectangular mini timeline, two circulars.")}
    ${stage("Pairing 2: dark wallpaper (the moonlit blue), 9:05 PM", lock(dark, DK, "9:05", inline(3, NIGHT), circ(1, NIGHT) + rect(2, NIGHT) + circ(3, NIGHT)), "A mini wheel, a big-time rectangular, a mini wheel with the next time.")}
  </div>
  <div class=row>${stage("Options on the photo wallpaper (circular 2x, rectangular 1.6x, inline 1.5x)", opts(photo, PH, DAY), "Circular: 1 mini wheel; 2 ring toward the next thing; 3 mini wheel with the time. Rectangular: 1 mini timeline; 2 big time with a mini wheel; 3 class progress.")}
  ${stage("The same on the dark wallpaper, at night", opts(dark, DK, NIGHT), "")}</div>`, 1240));

/* ---------- 10 Live Activity: native styling, the app's sun-path orange for the progress ---------- */
const ORANGE = "#f5a524";
function laBanner(o: { title: string; big: string; l1: string; l2: string; f: number; key: CompanionKey; pose: Pose; minute: number; w?: number }) {
  const w = o.w ?? 371, bg = "#1d2b47", L = w - 28, f = tight(o.key, o.pose, o.minute, 2, [5, 21], [3, 22]), cx = 14 + 16 + (L - 32) * o.f, ly = 96;
  return `<div data-wd data-bg="${bg}" style="position:relative;width:${w}px;height:152px;border-radius:24px;background:${bg};box-shadow:0 6px 24px rgba(0,0,0,.3)">
    ${abs(14, 14, tx(13, o.title, { c: "rgba(255,255,255,.78)", w: 600 }))}${abs(14, 30, tx(26, o.big, { c: "#fff", w: 700, x: "letter-spacing:-.3px" }))}
    <div style="position:absolute;left:14px;top:${ly - 3}px;width:${L}px;height:6px;border-radius:3px;background:rgba(255,255,255,.22)"></div>
    <div style="position:absolute;left:14px;top:${ly - 3}px;width:${cx - 14}px;height:6px;border-radius:3px;background:${ORANGE}"></div>
    ${abs(cx - f.w / 2, ly - f.h + 3, f.svg)}
    ${abs(14, 112, tx(13, o.l1, { c: "#fff", w: 600 }))}${abs(14, 130, tx(13, o.l2, { c: "rgba(255,255,255,.78)" }))}</div>`;
}
const SH = { title: "Target shift", big: "Off at 9:00 PM", l1: "Then: Lab report due 11:59 PM", l2: "2 h 59 min free after work", f: 1.5 / 8, key: "ray" as CompanionKey, pose: "sip" as Pose, minute: min(14, 30) };
const CL = { title: "Calculus", big: "Until 10:50 AM", l1: "Next: Chemistry at 11:30 AM", l2: "40 min between classes", f: 20 / 50, key: "ray" as CompanionKey, pose: "read" as Pose, minute: min(10, 20) };
const doneLA = () => { const f = tight("moon", "stretch", min(21, 5), 2, [5, 21], [3, 22]); return `<div data-wd data-bg="#1d2b47" style="position:relative;width:371px;height:112px;border-radius:24px;background:#1d2b47;box-shadow:0 6px 24px rgba(0,0,0,.3)">
   ${abs(14, 14, icon16("star", 32))}${abs(14 + 16 - f.w / 2 + 0, 58, f.svg)}
   ${abs(78, 14, tx(26, "Shift done!", { c: "#fff", w: 700 }))}${abs(78, 50, tx(13, "Target shift is over. Nice work.", { c: "rgba(255,255,255,.78)" }))}
   <div data-bg="${ORANGE}" style="position:absolute;left:78px;top:70px;height:30px;padding:0 14px;border-radius:15px;background:${ORANGE};display:flex;align-items:center">${tx(13, "Tap to catch your star", { c: "#1a1a1a", w: 700 })}</div></div>`; };
const phoneTop = (inner: string, h: number) => `<div class="wall" style="width:393px;height:${h}px;border-radius:40px 40px 0 0;position:relative;overflow:hidden"><div style="position:absolute;left:0;right:0;top:11px;display:flex;justify-content:center">${inner}</div></div>`;
const isl = (inner: string, w: number, h: number, r: number) => `<div data-wd data-bg="#000" style="width:${w}px;height:${h}px;border-radius:${r}px;background:#000;position:relative">${inner}</div>`;
const sk2 = (k: CompanionKey, p: Pose, m: number) => tight(k, p, m, 2, [5, 21], [3, 22]);
const islCompact = (k: CompanionKey, p: Pose, m: number, right: string) => { const f = sk2(k, p, m); return isl(abs(26.17 - f.w / 2, 18.33 - f.h / 2, f.svg) + `<div class="flex ac" style="position:absolute;right:0;top:0;width:52.33px;height:36.67px;justify-content:center">${tx(11, right, { c: "#fff", w: 700, x: "overflow:visible" })}</div>`, 126, 36.67, 18.3); };
function islExpanded(o: Parameters<typeof laBanner>[0]) {
  const w = 371, L = w - 40, f = sk2(o.key, o.pose, o.minute), cx = 20 + 16 + (L - 32) * o.f, ly = 100, g = tight(o.key, o.pose, o.minute, 1, [6, 17], [4, 19]);
  return isl(abs(20, 26 - g.h / 2, g.svg) + abs(20 + g.w + 8, 26 - 8, tx(13, o.title, { c: "rgba(255,255,255,.78)", w: 600 })) + abs(w - 20 - 131, 26 - 10, tx(17, o.big.replace("Off at ", "Off "), { c: "#fff", w: 700, x: "width:131px;text-align:right" })) +
    `<div style="position:absolute;left:20px;top:${ly - 3}px;width:${L}px;height:6px;border-radius:3px;background:rgba(255,255,255,.22)"></div><div style="position:absolute;left:20px;top:${ly - 3}px;width:${cx - 20}px;height:6px;border-radius:3px;background:${ORANGE}"></div>` + abs(cx - f.w / 2, ly - f.h + 3, f.svg) + abs(20, 124, tx(13, o.l1, { c: "#fff", w: 600, x: "width:331px" })), w, 156, 44);
}
const lockWall = (inner: string, clock: string) => `<div class="wall" data-bg="#403d73" style="width:393px;border-radius:40px;padding:48px 11px 24px;display:flex;flex-direction:column;gap:12px;align-items:center">${tx(16, "Tuesday, December 8", { c: "rgba(255,255,255,.78)", w: 600 })}${tx(72, clock, { c: "#fff", w: 700, x: "line-height:76px;letter-spacing:-2px" })}<div style="height:14px"></div>${inner}</div>`;
writeFileSync(`${OUT}/10-live-activity-round2.html`, page("Live Activity (native styling)", "One surface, one big phrase, a progress line in the app's sun-path orange with the skyling as the knob (centred on the fill's end, its boots on the line), then \"Then: ...\" smaller. Heights stay under Apple's 160 pt.",
  `<div class=row>${stage("Lock Screen: a shift at 2:30 PM, then the end moment (9:05 PM)", lockWall(laBanner(SH) + doneLA(), "2:30"), "")}${stage("Lock Screen: a class at 10:20 AM", lockWall(laBanner(CL), "10:20"), "")}
   <div class="col" style="gap:20px">${stage("Island: compact", phoneTop(islCompact("ray", "sip", min(14, 30), "Off 9 PM"), 62), "")}${stage("Island: expanded", phoneTop(islExpanded(SH), 190), "The island is system black.")}</div></div>`, 1260));
