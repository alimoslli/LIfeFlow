// Round 2: more native-looking widgets, with the wheel and the timeline back (a closed gauge wheel, a half wheel on the large one).
import { writeFileSync } from "fs";
import { skyling, icon16, icon12, mono, skyCss, stars, min, skyAt, css, mix, SUN, type CompanionKey, type Pose } from "./lib";
import { page, T, stage } from "./pages";
const OUT = process.argv[2];

/* ---------- helpers ---------- */
const WH = (a: number) => `rgba(255,255,255,${a})`;
const P1 = WH(0.96), P2 = WH(0.78), P3 = WH(0.5); // vibrant: one tint, three levels
const hm = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const hs = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return mm ? `${h % 12 || 12}:${String(mm).padStart(2, "0")}` : `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`; };
const tx = (size: number, text: string, o: { c?: string; w?: number; x?: string } = {}) => `<div class="t" style="font-size:${size}px;font-weight:${o.w ?? 400};color:${o.c ?? P1};${o.x ?? ""}">${text}</div>`;
const gray = (html: string) => `<div style="filter:grayscale(1) brightness(1.7) contrast(1.05);flex:none">${html}</div>`;
const faceG = (key: CompanionKey, pose: Pose, minute: number, cell = 1.5) => gray(skyling(key, pose, minute, cell, [4, 6, 16, 12], 0, false));
const iconG = (e: string, pt: number) => gray(icon12(e, pt));

type Stop = { m: number; icon: string; name: string; done?: boolean };
const DAY: { now: number; key: CompanionKey; pose: Pose; stops: Stop[] } = {
  now: min(10, 20), key: "ray", pose: "read",
  stops: [{ m: min(10), icon: "📚", name: "Calculus", done: true }, { m: min(11, 30), icon: "🧪", name: "Chemistry" }, { m: min(13), icon: "💼", name: "Target shift" }, { m: min(23, 59), icon: "📄", name: "Lab report" }],
};
const NIGHT: typeof DAY = { now: min(21, 5), key: "moon", pose: "idle", stops: [{ m: min(13), icon: "💼", name: "Target shift", done: true }, { m: min(23, 59), icon: "📄", name: "Lab report" }] };

/* ---------- the wheel as a gauge: the waking day (6 AM to midnight) around 300 degrees, gap at the bottom ---------- */
const D0 = 210, SWEEP = 300;
const fOf = (m: number) => Math.max(0, Math.min(1, (m - 360) / 1080));
const degOf = (f: number) => (D0 + SWEEP * f) % 360;
const pol = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)];
function arc(cx: number, cy: number, r: number, d1: number, sweepDeg: number) {
  const [x1, y1] = pol(cx, cy, r, d1), [x2, y2] = pol(cx, cy, r, d1 + sweepDeg);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${sweepDeg > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
/** A ring gauge. mode "day": the waking day with ticks for the stops and a filled arc to now. */
function gauge(S: number, r: number, w: number, o: { f: number; ticks?: Stop[]; sun?: boolean; knob?: boolean; full?: boolean; fromF?: number }) {
  const c = S / 2;
  const d0 = o.full ? 0 : D0, sw = o.full ? 360 : SWEEP;
  let g = `<path d="${arc(c, c, r, d0, o.full ? 359.9 : sw)}" fill="none" stroke="${WH(0.28)}" stroke-width="${w}" stroke-linecap="round"/>`;
  const a1 = d0 + sw * (o.fromF ?? 0), span = sw * (o.f - (o.fromF ?? 0));
  if (span > 0.5) g += `<path d="${arc(c, c, r, a1, span)}" fill="none" stroke="${P1}" stroke-width="${w}" stroke-linecap="round"/>`;
  if (o.sun) {
    const f1 = fOf(SUN.rise), f2 = fOf(SUN.set);
    g += `<path d="${arc(c, c, r - w / 2 - 3.5, degOf(f1), SWEEP * (f2 - f1))}" fill="none" stroke="#ffd77a" stroke-width="2" stroke-linecap="round" opacity=".95"/>`;
  }
  for (const s of o.ticks ?? []) {
    const d = degOf(fOf(s.m));
    const [xa, ya] = pol(c, c, r - w / 2 - 1.5, d), [xb, yb] = pol(c, c, r - w / 2 - 7, d);
    g += `<line x1="${xa}" y1="${ya}" x2="${xb}" y2="${yb}" stroke="${s.done ? P3 : P1}" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (o.knob) { const [x, y] = pol(c, c, r, d0 + sw * o.f); g += `<circle cx="${x}" cy="${y}" r="${w / 2 + 2}" fill="${P1}"/>`; }
  return `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" style="position:absolute;left:0;top:0">${g}</svg>`;
}

/* ---------- Lock Screen accessory widgets (vibrant: white at three levels, no colour) ---------- */
const glass = (w: number, h: number, r: number, inner: string, extra = "") => `<div style="position:relative;width:${w}px;height:${h}px;border-radius:${r}px;background:${WH(0.16)};flex:none;${extra}">${inner}</div>`;
const nextOf = (d: typeof DAY) => d.stops.find((s) => s.m > d.now)!;
const abs = (l: number, t: number, html: string, x = "") => `<div style="position:absolute;left:${l}px;top:${t}px;${x}">${html}</div>`;

function circ(kind: 1 | 2 | 3, d: typeof DAY) {
  const nx = nextOf(d);
  if (kind === 1) {
    const f = fOf(d.now);
    return glass(72, 72, 36, gauge(72, 31, 5, { f, ticks: d.stops, knob: false }) + abs(24, 27, faceG(d.key, d.pose, d.now)));
  }
  if (kind === 2) {
    const prev = [...d.stops].reverse().find((s) => s.m <= d.now)?.m ?? 360;
    const f = (d.now - prev) / (nx.m - prev);
    return glass(72, 72, 36, gauge(72, 31, 5, { f, full: true }) + abs(24, 12, iconG(nx.icon, 24)) + `<div style="position:absolute;left:0;right:0;top:41px;display:flex;justify-content:center">${tx(11, hs(nx.m).replace(" ", ""), { w: 600 })}</div>`);
  }
  const f = fOf(d.now);
  const [t, ap] = hm(nx.m).split(" ");
  return glass(72, 72, 36, gauge(72, 31, 4, { f, knob: true }) + `<div style="position:absolute;left:0;right:0;top:11px;display:flex;flex-direction:column;align-items:center">${faceG(d.key, d.pose, d.now, 1)}${tx(18, t, { w: 700, x: "line-height:20px;margin-top:1px" })}${tx(11, ap, { c: P2, w: 600, x: "line-height:12px" })}</div>`);
}

/** The next hours as a thin line: dots for the stops, the face as the "now" marker. */
function miniLine(w: number, d: typeof DAY, hours = 4) {
  const x0 = 12, span = w - 12 - 6;
  const xs = (m: number) => x0 + (span * (m - d.now)) / (hours * 60);
  let g = `<div style="position:absolute;left:${x0}px;right:0;top:9px;height:2px;background:${WH(0.3)}"></div>`;
  d.stops.filter((s) => s.m > d.now && s.m <= d.now + hours * 60).forEach((s) => {
    g += abs(xs(s.m) - 4, 6, `<div style="width:8px;height:8px;border-radius:4px;background:${P1}"></div>`);
    g += `<div class="t" style="position:absolute;left:${xs(s.m) - 20}px;width:40px;top:18px;text-align:center;font-size:11px;color:${P2};overflow:visible">${hs(s.m).replace(" AM", "").replace(" PM", " PM")}</div>`;
  });
  g += abs(0, -4, faceG(d.key, d.pose, d.now));
  return `<div style="position:relative;height:30px;width:${w}px">${g}</div>`;
}
function rect(kind: 1 | 2 | 3, d: typeof DAY) {
  const nx = nextOf(d);
  if (kind === 1)
    return glass(160, 72, 20, `<div style="position:absolute;left:12px;right:8px;top:9px;display:flex;gap:6px;align-items:baseline;white-space:nowrap">${tx(15, nx.name, { w: 700 })}${tx(15, hs(nx.m), { c: P2 })}</div>` + abs(12, 36, miniLine(140, d)));
  if (kind === 2) {
    const [t, ap] = hm(nx.m).split(" ");
    const after = d.stops.find((s) => s.m > nx.m);
    return glass(160, 72, 20, `<div style="position:absolute;left:12px;top:7px;display:flex;align-items:baseline;gap:3px">${tx(30, t, { w: 700, x: "line-height:34px" })}${tx(13, ap, { c: P2, w: 600 })}</div>` + abs(12, 41, tx(13, nx.name, { w: 600 })) + abs(12, 56, tx(11, after ? `Then ${after.name.replace("Target shift", "Shift")} ${hs(after.m)}` : "Tomorrow 9 AM", { c: P2, x: "width:104px" })) + abs(112, 14, `<div style="position:relative;width:44px;height:44px">${gauge(44, 18, 4, { f: fOf(d.now) })}${abs(10, 14, faceG(d.key, d.pose, d.now, 1))}</div>`));
  }
  // class mode: now in a class, a progress line with the face as the knob
  const cls = d === NIGHT ? { name: "Target shift", s: min(13), e: min(21), now: min(19, 30), key: "star" as CompanionKey, pose: "sip" as Pose } : { name: "Calculus", s: min(10), e: min(10, 50), now: d.now, key: d.key, pose: d.pose };
  const f = (cls.now - cls.s) / (cls.e - cls.s);
  const L = 136, kx = 12 + L * f;
  return glass(160, 72, 20, abs(12, 8, tx(15, cls.name, { w: 700 })) + abs(12, 26, tx(13, `until ${hm(cls.e)}`, { c: P2 })) +
    `<div style="position:absolute;left:12px;top:60px;width:${L}px;height:3px;border-radius:2px;background:${WH(0.3)}"></div><div style="position:absolute;left:12px;top:60px;width:${L * f}px;height:3px;border-radius:2px;background:${P1}"></div>` + abs(kx - 12, 42, faceG(cls.key, cls.pose, cls.now)));
}
function inline(kind: 1 | 2 | 3, d: typeof DAY) {
  const nx = kind === 3 ? d.stops[d.stops.length - 1] : nextOf(d);
  const txt = kind === 1 ? `${nx.name} at ${hm(nx.m)}` : kind === 2 ? "Off at 9:00 PM" : `${nx.name} due ${hm(nx.m)}`;
  const lead = kind === 2 ? faceG(d.key, d.pose, d.now) : iconG(nx.icon, 18);
  return `<div class="flex ac" style="height:26px;gap:6px;white-space:nowrap">${lead}${tx(14, txt, { w: 600 })}</div>`;
}

/* ---------- wallpapers ---------- */
const photo = `background:
  radial-gradient(120% 30% at 30% 72%, rgba(255,190,140,.55), transparent 60%),
  radial-gradient(60% 18% at 80% 30%, rgba(255,255,255,.10), transparent 70%),
  linear-gradient(180deg,#1a3060 0%,#35467f 48%,#5b5a92 66%,#d98a7c 80%,#f1bd86 84%,#2b3858 84.2%,#1b2744 100%)`;
const dark = `background:linear-gradient(180deg,#152643 0%,#1a2e50 60%,#1e3150 100%)`;
const PH_BG = "#5b5a92", DK_BG = "#172a48";
function lock(wall: string, bgc: string, clock: string, inl: string, row: string, date = "Tuesday, December 8") {
  return `<div data-bg="${bgc}" style="position:relative;width:393px;height:400px;border-radius:44px;overflow:hidden;${wall};padding-top:58px;display:flex;flex-direction:column;align-items:center">
    ${tx(17, date, { c: P1, w: 600 })}<div style="height:6px"></div>${inl}<div style="height:0px"></div>${tx(88, clock, { w: 700, x: "line-height:94px;letter-spacing:-2px;color:rgba(255,255,255,.92)" })}
    <div style="height:30px"></div><div class="flex" style="gap:8px">${row}</div></div>`;
}
const tile = (wall: string, bgc: string, w: number, inner: string, scale = 1) => `<div data-bg="${bgc}" style="${wall};border-radius:28px;padding:22px;width:${w}px"><div style="transform:scale(${scale});transform-origin:0 0;display:flex;flex-direction:column;gap:12px;width:max-content;margin-bottom:${scale > 1 ? "var(--mb,0)" : 0}">${inner}</div></div>`;

const lockPage = () => {
  const L1 = lock(photo, PH_BG, "10:20", inline(1, DAY), rect(1, DAY) + circ(1, DAY) + circ(2, DAY));
  const L2 = lock(dark, DK_BG, "9:05", inline(3, NIGHT), circ(1, NIGHT) + rect(2, NIGHT) + circ(3, NIGHT), "Tuesday, December 8");
  const opts = (wall: string, bgc: string, d: typeof DAY) => `<div data-bg="${bgc}" style="${wall};border-radius:28px;padding:24px;width:560px;display:flex;flex-direction:column;gap:20px">
      <div class="flex" style="gap:20px;zoom:2">${circ(1, d)}${circ(2, d)}${circ(3, d)}</div>
      <div style="zoom:1.6;display:flex;flex-direction:column;gap:10px">${rect(1, d)}${rect(2, d)}${rect(3, d)}</div>
      <div style="zoom:1.5;display:flex;flex-direction:column;gap:6px">${inline(1, d)}${inline(2, d)}${inline(3, d)}</div></div>`;
  return page("Lock Screen widgets, round 2 (vibrant, one tint)",
    "Real accessory sizes: circular 72 pt, rectangular 160 x 72 pt, inline 234 x 26 pt. Drawn as iOS draws them: white at three opacities over the wallpaper, no colour. The wheel is a gauge ring for the waking day (6 AM to midnight, gap at the bottom): ticks are the stops, the filled arc runs to now.",
    `<div class=row>
      ${stage("Pairing 1: photo wallpaper, 10:20 AM in class", L1, "Inline next thing, then a rectangular mini timeline and two circulars (day ring with the skyling, ring toward the next thing).")}
      ${stage("Pairing 2: dark wallpaper (the moonlit blue), 9:05 PM", L2, "Circular day ring with Dreamy, a rectangular with a big time, and a circular with the skyling riding the ring. Inline shows what is still due.")}
    </div>
    <div class=row>
      ${stage("Options on the photo wallpaper (circular x2 size, rectangular x1.6, inline x1.5)", opts(photo, PH_BG, DAY), "Circular 1 day ring + face; 2 ring toward the next thing + icon and time; 3 big time with the skyling as the knob. Rectangular 1 mini timeline; 2 big time + ring; 3 class progress.")}
      ${stage("The same on the dark wallpaper, at night", opts(dark, DK_BG, NIGHT), "Same widgets with the night's data: Dreamy, the shift done, the lab report next.")}
    </div>`, 1060);
};
writeFileSync(`${OUT}/06-lock-screen-round2.html`, lockPage());

/* ---------- home widgets: full-bleed sky colour, no inner cards ---------- */
function bgFor(minute: number) {
  const [t] = skyAt(minute, SUN.rise, SUN.set);
  const a = mix(t, [10, 22, 48], 0.45), b = mix(t, [10, 22, 48], 0.78);
  return { grad: `linear-gradient(180deg,${css(a)},${css(b)})`, top: `rgb(${a.map(Math.round)})` };
}
/** The closed wheel for the home screen: the gauge ring with stop icons on it, a sky disc inside, the skyling standing in it. */
function wheel(S: number, minute: number, key: CompanionKey, pose: Pose, stops: Stop[], iconPt = 18, ringW = 5) {
  const c = S / 2, r = S / 2 - iconPt / 2 - 1;
  const inner = r - ringW / 2 - 7;
  const f = fOf(minute);
  const icons = stops.map((s) => {
    const [x, y] = pol(c, c, r, degOf(fOf(s.m)));
    return abs(x - iconPt / 2, y - iconPt / 2, `<div style="opacity:${s.done ? 0.55 : 1}">${icon12(s.icon, iconPt)}</div>`);
  }).join("");
  const [kx, ky] = pol(c, c, r, degOf(f));
  const sk = Math.min(3, Math.floor((inner * 1.7) / 18));
  return `<div style="position:relative;width:${S}px;height:${S}px;flex:none">
    ${gauge(S, r, ringW, { f, sun: true })}
    <div style="position:absolute;left:${c - inner}px;top:${c - inner}px;width:${inner * 2}px;height:${inner * 2}px;border-radius:50%;background:${skyCss(minute)};overflow:hidden">${stars(minute, inner * 2, inner * 1.4)}</div>
    ${abs(c - 8 * sk, c + inner - 18 * sk + 4, skyling(key, pose, minute, sk, [4, 5, 16, 18], 0, false))}
    ${abs(kx - 6, ky - 6, `<div style="width:12px;height:12px;border-radius:6px;background:#fff;box-shadow:0 0 0 2px ${WH(0.35)}"></div>`)}
    ${icons}</div>`;
}
const homeBox = (w: number, h: number, minute: number, inner: string, rain = false) => {
  const b = bgFor(minute);
  return `<div data-bg="${rain ? "#46526b" : b.top}" style="position:relative;width:${w}px;height:${h}px;border-radius:22px;overflow:hidden;background:${rain ? "linear-gradient(180deg,#46526b,#2c374e)" : b.grad};box-shadow:0 8px 22px rgba(0,0,0,.28)">${inner}</div>`;
};
const wallTile = (inner: string, w?: number) => `<div class=wall style="padding:18px;border-radius:30px;display:inline-block;${w ? `width:${w}px` : ""}">${inner}</div>`;

// 07 small, two options
function smallA(minute: number, d: typeof DAY, soft: string, nx: Stop) {
  return homeBox(158, 158, minute,
    abs(33, 6, wheel(92, minute, d.key, d.pose, d.stops, 12, 4)) +
    abs(14, 101, tx(17, nx.name, { w: 700 })) + abs(14, 121, tx(13, hm(nx.m), { c: P1, w: 600 })) + abs(14, 137, tx(11, soft, { c: P2, w: 500 })));
}
function smallB(minute: number, d: typeof DAY, soft: string, nx: Stop) {
  const [t, ap] = hm(nx.m).split(" ");
  return homeBox(158, 158, minute,
    abs(14, 12, icon12(nx.icon, 24)) + abs(14, 42, tx(11, soft, { c: P2, w: 600 })) +
    abs(66, 6, wheel(92, minute, d.key, d.pose, d.stops, 12, 4)) +
    abs(14, 100, tx(15, nx.name, { w: 600, c: P2 })) +
    abs(14, 118, `<div style="display:flex;align-items:baseline;gap:4px">${tx(32, t, { w: 700, x: "line-height:34px;letter-spacing:-.5px" })}${tx(15, ap, { c: P2, w: 600 })}</div>`));
}
const m1 = min(9, 36), m2 = min(21, 5);
const D9: typeof DAY = { ...DAY, now: m1, pose: "stretch", stops: [{ m: min(10), icon: "📚", name: "Calculus" }, { m: min(11, 30), icon: "🧪", name: "Chemistry" }, { m: min(13), icon: "💼", name: "Target shift" }, { m: min(23, 59), icon: "📄", name: "Lab report" }] };
const D21: typeof DAY = { now: m2, key: "moon", pose: "idle", stops: NIGHT.stops };
writeFileSync(`${OUT}/07-small-widget-round2.html`, page("Small home widget, round 2 (158 x 158 pt)",
  "One full-bleed sky colour, no inner cards, no chips. The closed wheel is the picture: the day's ring with the sun's path (gold, inside) and the stops as pixel icons on it, a sky disc, the skyling standing in it at now. Type has one big word and one small line.",
  `<div class=row>
    ${stage("Option A, morning 9:36 AM", wallTile(smallA(m1, D9, "in 24 min", D9.stops[0])), "Wheel on top, the next thing's name big, its clock time and the soft in 24 min under it.")}
    ${stage("Option B, morning 9:36 AM", wallTile(smallB(m1, D9, "in 24 min", D9.stops[0])), "Big time like Apple's Calendar and Clock widgets; the wheel smaller at the top right.")}
    ${stage("Option A, night 9:05 PM", wallTile(smallA(m2, D21, "in 2 h 54 min", D21.stops[1])), "Dreamy in the night sky disc; the gold sun path is the day behind it.")}
    ${stage("Option B, night 9:05 PM", wallTile(smallB(m2, D21, "in 2 h 54 min", D21.stops[1])), "The same at night.")}
  </div>`, 1000));

// 08 medium
function medium(minute: number, d: typeof DAY) {
  const nx = d.stops.find((s) => s.m > minute)!;
  const rest = d.stops.filter((s) => s.m > nx.m).slice(0, 2);
  const [t, ap] = hm(nx.m).split(" ");
  const rows = rest.map((s, i) => `<div style="position:relative;height:24px;display:flex;align-items:center;gap:8px">${icon12(s.icon, 18)}${tx(13, s.name.replace("Target shift", "Shift"), { w: 600, x: "width:70px" })}${tx(13, hm(s.m), { c: P2 })}</div>`).join("");
  return homeBox(338, 158, minute,
    abs(10, 14, wheel(130, minute, d.key, d.pose, d.stops, 18, 5)) +
    abs(158, 14, tx(13, "Next", { c: P2, w: 600 })) +
    abs(158, 30, tx(20, nx.name, { w: 700 })) +
    abs(158, 54, `<div style="display:flex;align-items:baseline;gap:4px">${tx(30, t, { w: 700, x: "line-height:32px;letter-spacing:-.5px" })}${tx(15, ap, { c: P2, w: 600 })}</div>`) +
    abs(158, 98, `<div style="width:168px;display:flex;flex-direction:column;gap:2px"><div style="position:absolute;left:8px;top:0;bottom:0;width:2px;background:${WH(0.25)}"></div>${rows}</div>`));
}
writeFileSync(`${OUT}/08-medium-widget.html`, page("Medium home widget (338 x 158 pt)", "The wheel on the left; on the right Next in big type and the next two stops as a short timeline (icon, name, clock time).",
  `<div class=row>${stage("In class, 10:20 AM", wallTile(medium(DAY.now, DAY)), "Done work is dimmed on the ring; the skyling reads in the disc.")}${stage("Night, 9:05 PM", wallTile(medium(m2, D21)), "At night the next thing is the lab report; the shift is done.")}</div>`, 860));


/* ---------- steps and flips: what a widget can do is a tap (App Intent), so the wheel flips to the timeline and arrows step ---------- */
type Item = { now?: boolean; m: number; icon: string; name: string; done?: boolean };
const itemsOf = (stops: Stop[], now: number): Item[] => [...stops.map((s) => ({ ...s })), { now: true, m: now, icon: "", name: "Now" }].sort((a, b) => a.m - b.m);
const arrowBtn = (dir: "back" | "next", pt: number, dim = false) => `<div style="width:${pt}px;height:${pt}px;border-radius:${pt / 2}px;background:${WH(0.2)};display:flex;align-items:center;justify-content:center;opacity:${dim ? 0.4 : 1}">${mono("back", pt >= 44 ? 24 : 16, P1, dir === "next")}</div>`;
const ripple = (x: number, y: number) => abs(x - 28, y - 28, `<div style="width:56px;height:56px;border-radius:28px;border:2px solid ${WH(0.75)};display:flex;align-items:center;justify-content:center"><div style="width:22px;height:22px;border-radius:11px;background:${WH(0.45)}"></div></div>`);
const tapMark = `<div style="align-self:center;display:flex;flex-direction:column;align-items:center;gap:2px;color:#142451;font-weight:700;font-size:13px"><div style="width:52px;height:52px;border-radius:26px;border:2px solid #142451;display:flex;align-items:center;justify-content:center">tap</div><div style="font-size:18px">&#8596;</div></div>`;
const WP = (inner: string) => `<div class=wall style="padding:18px;border-radius:30px;display:inline-block">${inner}</div>`;

/* the app's half wheel: centred on minute F (the skyling's stop), four hours either side; "now" is a white dot on the rim */
function half(W: number, F: number, now: number, d: typeof DAY, items: Item[], focus: number, pose: Pose, rain: boolean) {
  const R = 170, cx = W / 2, cy = 66 + R, perH = 11.5, LIM = 46;
  const ang = (m: number) => ((m - F) / 60) * perH;
  const P = (a: number): [number, number] => [cx + R * Math.sin((a * Math.PI) / 180), cy - R * Math.cos((a * Math.PI) / 180)];
  const seg = (a1: number, a2: number, col: string) => `<path d="M${P(a1)[0]} ${P(a1)[1]}A${R} ${R} 0 0 1 ${P(a2)[0]} ${P(a2)[1]}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`;
  const an = Math.max(-LIM, Math.min(LIM, ang(now)));
  let g = seg(-LIM, LIM, WH(0.28)) + seg(-LIM, an, P1);
  const icons = items.filter((s, i) => !s.now && i !== focus && Math.abs(ang(s.m)) <= LIM - 2).map((s) => { const [x, y] = P(ang(s.m)); return abs(x - 12, y - 12, `<div style="opacity:${s.done ? 0.55 : 1}">${icon12(s.icon, 24)}</div>`); }).join("");
  const [kx, ky] = P(an);
  const knob = abs(kx - 6, ky - 6, `<div style="width:12px;height:12px;border-radius:6px;background:#fff;box-shadow:0 0 0 2px ${WH(0.35)}"></div>`);
  return `<div style="position:relative;width:${W}px;height:130px">
    <svg width="${W}" height="130" style="position:absolute;left:0;top:0">${g}</svg>
    ${rain ? Array.from({ length: 22 }, (_, i) => abs((i * 41) % W, (i * 17) % 50, `<div style="width:2px;height:8px;background:rgba(235,242,255,.55)"></div>`)).join("") : ""}
    ${knob}${abs(cx - 24, 14, skyling(d.key, pose, F, 3, [4, 5, 16, 18], 0, false))}${icons}</div>`;
}
/* the flat face: the day as a line of stops in order, the skyling standing on the one it is at */
function lineFace(W: number, d: typeof DAY, items: Item[], focus: number, pose: Pose, rain: boolean, big = true) {
  const n = items.length, x0 = big ? 48 : 14, span = big ? W - 96 : W - 28;
  const X = (i: number) => x0 + (span * (i + 0.5)) / n;
  let g = `<div style="position:absolute;left:${big ? 40 : 8}px;right:${big ? 40 : 8}px;top:${big ? 100 : 64}px;height:2px;background:${WH(0.45)}"></div>`;
  items.forEach((s, i) => {
    const x = X(i), ly = big ? 100 : 64;
    g += abs(x - 3, ly - 2, `<div style="width:6px;height:6px;border-radius:3px;background:${s.done ? WH(0.55) : P1}"></div>`);
    if (!s.now && i !== focus) g += big ? abs(x - 12, ly - 32, `<div style="opacity:${s.done ? 0.55 : 1}">${icon12(s.icon, 24)}</div>`) : abs(x - 6, ly + 6, `<div style="opacity:${s.done ? 0.55 : 1}">${icon12(s.icon, 12)}</div>`);
    if (big) g += `<div class="t" style="position:absolute;left:${x - 21}px;width:42px;top:${ly + 8}px;text-align:center;font-size:11px;color:${i === focus ? P1 : P2};overflow:visible">${s.now ? "Now" : hs(s.m).replace(" AM", "").replace(" PM", "p")}</div>`;
  });
  const cell = big ? 3 : 2, h = 18 * cell, ly = big ? 100 : 64;
  g += abs(X(focus) - 8 * cell, ly - h + 2, skyling(d.key, pose, items[focus].m, cell, [4, 5, 16, 18], 0, false));
  if (rain) g += Array.from({ length: 22 }, (_, i) => abs((i * 41) % W, (i * 17) % 50, `<div style="width:2px;height:8px;background:rgba(235,242,255,.55)"></div>`)).join("");
  return `<div style="position:relative;width:${W}px;height:${big ? 130 : 84}px">${g}</div>`;
}
const stripRow = (W: number, F: number, d: typeof DAY, now: number, overlap?: [number, number]) => {
  const x0 = 6, sp = W - 12, X = (m: number) => x0 + (sp * (m - 360)) / 1080;
  let g = `<div style="position:absolute;left:${x0}px;right:6px;top:20px;height:3px;border-radius:2px;background:${WH(0.28)}"></div><div style="position:absolute;left:${x0}px;width:${X(now) - x0}px;top:20px;height:3px;border-radius:2px;background:${P1}"></div>`;
  if (overlap) g += `<div style="position:absolute;left:${X(overlap[0])}px;width:${X(overlap[1]) - X(overlap[0])}px;top:17px;height:9px;border-radius:5px;background:#ffd77a"></div>`;
  else d.stops.forEach((s) => (g += abs(X(s.m) - 4, 18, `<div style="width:8px;height:8px;border-radius:4px;background:${s.done ? WH(0.55) : P1}"></div>`)));
  [{ m: min(8), t: "8 AM" }, { m: min(12), t: "12 PM" }, { m: min(16), t: "4 PM" }, { m: min(20), t: "8 PM" }].forEach((l) => (g += `<div class="t" style="position:absolute;left:${X(l.m) - 20}px;width:40px;top:30px;text-align:center;font-size:11px;color:${P2}">${l.t}</div>`));
  g += abs(X(F) - 12, -2, faceG(d.key, d.pose, F));
  return `<div style="position:relative;height:44px;width:${W}px">${g}</div>`;
};
const tickRow = (name: string, due: string, last = false) => `<div style="height:44px;display:flex;align-items:center;position:relative">
   <div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;flex:none"><div style="width:24px;height:24px;border-radius:12px;border:2px solid ${P2}"></div></div>
   <div style="flex:1;min-width:0">${tx(17, name)}</div><div>${tx(13, due, { c: P2 })}</div>
   ${last ? "" : `<div style="position:absolute;left:44px;right:0;bottom:0;height:1px;background:${WH(0.2)}"></div>`}</div>`;

function large(o: { clash?: boolean; face?: "wheel" | "line"; focus?: number; tap?: boolean }) {
  const clash = !!o.clash, minute = min(12, 10), W = 338, H = 354;
  const stops: Stop[] = [{ m: min(10), icon: "📚", name: "Calculus", done: true }, { m: min(11, 30), icon: "🧪", name: "Chemistry", done: true }, ...(clash ? [{ m: min(12, 30), icon: "👥", name: "Study group" }] : []), { m: min(13), icon: "💼", name: "Target shift" }, { m: min(23, 59), icon: "📄", name: "Lab report" }];
  const d: typeof DAY = { now: minute, key: "ray", pose: "idle", stops };
  const items = itemsOf(stops, minute), nowIdx = items.findIndex((i) => i.now);
  const focus = o.focus ?? nowIdx, f = items[focus], F = f.m;
  const shown = f.now ? items[nowIdx + 1] : f;
  const tag = f.now ? "NEXT" : focus === nowIdx + 1 ? "STOP" : "THEN";
  const pose: Pose = clash && f.now ? "surprised" : "idle";
  const head = o.face === "line" ? lineFace(W - 32, d, items, focus, pose, clash) : half(W - 32, F, minute, d, items, focus, pose, clash);
  const body = clash
    ? `<div style="position:absolute;left:16px;right:16px;top:206px">${tx(17, "Study group overlaps your shift", { w: 700 })}<div style="height:3px"></div>${tx(13, "12:30 to 1:30 PM and 1:00 to 9:00 PM", { c: P2 })}</div>
       <div data-bg="#ffd77a" style="position:absolute;left:16px;right:16px;top:262px;height:48px;border-radius:24px;background:#ffd77a;display:flex;align-items:center;justify-content:center"><div class="t" style="font-size:17px;font-weight:700;color:#262320">Fix it</div></div>`
    : `<div style="position:absolute;left:12px;right:16px;top:206px">${tickRow("Email Prof. Lee", "Today")}${tickRow("Print lab report", "Today")}${tickRow("Return library book", "Wed", true)}</div>`;
  const hasPrev = focus > 0, hasNext = focus < items.length - 1;
  return homeBox(W, H, minute,
    abs(16, 6, head) + (o.tap ? ripple(W / 2, 70) : "") +
    abs(W - 16 - 44, 8, `<div style="width:44px;height:44px;border-radius:22px;background:${WH(0.2)};display:flex;align-items:center;justify-content:center">${faceG("ray", "talk", minute, 1.5)}</div>`) +
    abs(8, 62, arrowBtn("back", 44, !hasPrev)) + abs(W - 52, 62, arrowBtn("next", 44, !hasNext)) +
    abs(16, 134, `<div style="display:flex;align-items:baseline;gap:8px;width:306px">${tx(11, tag, { c: P2, w: 700, x: "letter-spacing:.06em" })}${tx(17, shown.name, { w: 700 })}${tx(17, hm(shown.m), { c: P2, w: 500 })}</div>`) +
    abs(16, 158, stripRow(W - 32, F, d, minute, clash ? [min(12, 30), min(13, 30)] : undefined)) + body, clash);
}
const L_NOTE = "Tick circles and arrows are 44 x 44 pt targets. The round Talk button opens a voice chat. Rows have hairlines, not boxes.";
writeFileSync(`${OUT}/09-large-widget-round2.html`, page("Large home widget, round 2 (338 x 354 pt)", "The half wheel across the top (the app's own: four hours either side, the skyling at now, stops as pixel icons on the rim), Next in type, the day as a thin strip, then a native list with round tick circles. Arrows step the skyling, the wheel flips to a flat timeline (picture 12). Rainy variant: one capsule button.",
  `<div class=row>${stage("A calm moment, 12:10 PM", WP(large({})), L_NOTE)}${stage("A clash, rainy", WP(large({ clash: true })), "The strip shows the overlap as one gold bar. One capsule button: Fix it.")}</div>`, 860));

/* ---------- 11 small: flip and step ---------- */
function smallLine(minute: number, focus: number, tap = false) {
  const stops: Stop[] = [{ m: min(10), icon: "📚", name: "Calculus", done: true }, { m: min(11, 30), icon: "🧪", name: "Chemistry" }, { m: min(13), icon: "💼", name: "Target shift" }, { m: min(23, 59), icon: "📄", name: "Lab report" }];
  const d: typeof DAY = { now: minute, key: "ray", pose: "idle", stops };
  const items = itemsOf(stops, minute), f = items[focus], nowIdx = items.findIndex((i) => i.now);
  const shown = f.now ? items[nowIdx + 1] : f;
  return homeBox(158, 158, minute,
    abs(10, 6, lineFace(138, d, items, focus, "idle", false, false)) +
    abs(14, 84, tx(15, shown.name, { w: 700 })) + abs(14, 102, tx(12, f.now ? `${hm(shown.m)} · next` : hm(shown.m), { c: P2, w: 500 })) +
    abs(10, 122, arrowBtn("back", 32, focus === 0)) + abs(116, 122, arrowBtn("next", 32, focus === items.length - 1)) +
    (tap ? "" : ""));
}
const m11 = min(11, 0);
const wheelStops: Stop[] = [{ m: min(10), icon: "📚", name: "Calculus", done: true }, { m: min(11, 30), icon: "🧪", name: "Chemistry" }, { m: min(13), icon: "💼", name: "Target shift" }, { m: min(23, 59), icon: "📄", name: "Lab report" }];
const smallWheelFace = () => homeBox(158, 158, m11, abs(33, 6, wheel(92, m11, "ray", "idle", wheelStops, 12, 4)) + abs(14, 101, tx(17, "Chemistry", { w: 700 })) + abs(14, 121, tx(13, "11:30 AM", { c: P1, w: 600 })) + abs(14, 137, tx(11, "in 30 min", { c: P2, w: 500 })) + ripple(79, 54));
writeFileSync(`${OUT}/11-small-flip-and-step.html`, page("Small widget: flip and step (158 x 158 pt)", "Spinning or dragging isn't possible in an iPhone widget; flip and step are what Apple allows. Tap the wheel and it flips to today's flat timeline; tap again and it flips back. On the timeline face two small round arrows (32 pt) step the skyling to the previous or next stop and the words change to that stop.",
  `<div class=row style="align-items:center">${stage("Face 1: the wheel", WP(smallWheelFace()), "The whole wheel is the tap target.")}${tapMark}${stage("Face 2: today's timeline", WP(smallLine(m11, 1)), "The skyling stands at now. Done work is dimmed.")}</div>
   <div class=row>${[1, 2, 3].map((k) => stage(["Step 0: now", "Step 1: next stop", "Step 2: the stop after"][k - 1], WP(smallLine(m11, k)), ["Arrow forward goes to Chemistry.", "Arrow forward goes to the shift. The back arrow returns.", "The skyling is at the shift; its name and time show."][k - 1])).join("")}</div>`, 1000));

/* ---------- 12 large: flip and step ---------- */
writeFileSync(`${OUT}/12-large-flip-and-step.html`, page("Large widget: flip and step (338 x 354 pt)", "Spinning or dragging isn't possible in an iPhone widget; flip and step are what Apple allows. Tap the wheel to flip to the flat timeline and tap again to flip back. The two round 44 pt arrows step the skyling to the previous or next stop, on the wheel or on the timeline, and the text shows that stop's name and time.",
  `<div class=row style="align-items:center">${stage("Face 1: the wheel", WP(large({ tap: true })), "Tap the wheel.")}${tapMark}${stage("Face 2: the flat timeline", WP(large({ face: "line" })), "Same list below, so ticking works on both faces.")}</div>
   <div class=row>${[1, 2, 3].map((k) => stage(["Step 0: now", "Step 1: the next stop", "Step 2: the stop after it"][k - 1], WP(large({ focus: 1 + k })), ["The skyling is at now; Next is the shift.", "One tap on the forward arrow: the skyling and the wheel move to the shift.", "Another tap: the lab report. The wheel turns to it."][k - 1])).join("")}</div>`, 1330));

/* ---------- 10 Live Activity, native styling ---------- */
function laBanner(o: { title: string; big: string; l1: string; l2: string; f: number; key: CompanionKey; pose: Pose; minute: number; w?: number }) {
  const w = o.w ?? 371, bg = "#1d2b47", L = w - 28;
  const kx = 14 + (L - 36) * o.f;
  return `<div data-bg="${bg}" style="position:relative;width:${w}px;height:152px;border-radius:24px;background:${bg};box-shadow:0 6px 24px rgba(0,0,0,.3)">
    ${abs(14, 12, tx(13, o.title, { c: P2, w: 600 }))}${abs(14, 28, tx(26, o.big, { w: 700, x: "letter-spacing:-.3px" }))}
    <div style="position:absolute;left:14px;top:92px;width:${L}px;height:6px;border-radius:3px;background:${WH(0.22)}"></div>
    <div style="position:absolute;left:14px;top:92px;width:${(L - 36) * o.f + 18}px;height:6px;border-radius:3px;background:#ffd77a"></div>
    ${abs(kx - 4, 92 + 6 - 17 * 2, skyling(o.key, o.pose, o.minute, 2, [4, 6, 16, 17], 0, false))}
    ${abs(14, 108, tx(13, o.l1, { w: 600 }))}${abs(14, 127, tx(13, o.l2, { c: P2 }))}</div>`;
}
const doneLA = () => `<div data-bg="#1d2b47" style="position:relative;width:371px;height:112px;border-radius:24px;background:#1d2b47;box-shadow:0 6px 24px rgba(0,0,0,.3)">
   ${abs(14, 14, icon16("star", 48))}${abs(14, 62, skyling("moon", "stretch", min(21, 5), 2, [4, 8, 16, 14], 0, false))}
   ${abs(78, 16, tx(26, "Shift done!", { w: 700 }))}${abs(78, 50, tx(13, "Target shift is over. Nice work.", { c: P2 }))}
   <div data-bg="#ffd77a" style="position:absolute;left:78px;top:70px;height:30px;padding:0 14px;border-radius:15px;background:#ffd77a;display:flex;align-items:center"><div class="t" style="font-size:13px;font-weight:700;color:#262320">Tap to catch your star</div></div></div>`;
import { } from "fs";
const phoneTop = (inner: string, h: number) => `<div class="wall" style="width:393px;height:${h}px;border-radius:40px 40px 0 0;position:relative;overflow:hidden"><div style="position:absolute;left:0;right:0;top:11px;display:flex;justify-content:center">${inner}</div></div>`;
const isl = (inner: string, w: number, h: number, r: number) => `<div data-bg="#000" style="width:${w}px;height:${h}px;border-radius:${r}px;background:#000;position:relative">${inner}</div>`;
const sk15 = (k: CompanionKey, p: Pose, m: number) => skyling(k, p, m, 1.5, [2, 3, 20, 21], 0, false);
const islCompact = (k: CompanionKey, p: Pose, m: number, right: string) => isl(`<div class="flex ac" style="position:absolute;left:0;top:0;width:52.33px;height:36.67px;justify-content:center">${sk15(k, p, m)}</div><div class="flex ac" style="position:absolute;right:0;top:0;width:52.33px;height:36.67px;justify-content:center">${tx(11, right, { w: 700, x: "overflow:visible" })}</div>`, 126, 36.67, 18.3);
function islExpanded(o: Parameters<typeof laBanner>[0]) {
  const L = 371 - 40, kx = 20 + (L - 36) * o.f;
  return isl(`${abs(20, 14, sk15(o.key, o.pose, o.minute))}${abs(60, 20, tx(13, o.title, { c: P2, w: 600 }))}${abs(220, 14, tx(17, o.big.replace("Off at ", "Off "), { w: 700, x: "width:131px;text-align:right" }))}
    <div style="position:absolute;left:20px;top:100px;width:${L}px;height:6px;border-radius:3px;background:${WH(0.22)}"></div><div style="position:absolute;left:20px;top:100px;width:${(L - 36) * o.f + 18}px;height:6px;border-radius:3px;background:#ffd77a"></div>
    ${abs(kx - 4, 106 - 34, skyling(o.key, o.pose, o.minute, 2, [4, 6, 16, 17], 0, false))}${abs(20, 124, tx(13, o.l1, { w: 600, x: "width:331px" }))}`, 371, 156, 44);
}
const SH = { title: "Target shift", big: "Off at 9:00 PM", l1: "Then: Lab report due 11:59 PM", l2: "2 h 59 min free after work", f: 1.5 / 8, key: "ray" as CompanionKey, pose: "sip" as Pose, minute: min(14, 30) };
const CL = { title: "Calculus", big: "Until 10:50 AM", l1: "Next: Chemistry at 11:30 AM", l2: "40 min between classes", f: 20 / 50, key: "ray" as CompanionKey, pose: "read" as Pose, minute: min(10, 20) };
const lockWall = (inner: string, clock: string) => `<div class="wall" data-bg="#403d73" style="width:393px;border-radius:40px;padding:48px 11px 24px;display:flex;flex-direction:column;gap:12px;align-items:center">${tx(16, "Tuesday, December 8", { c: P2, w: 600 })}${tx(72, clock, { w: 700, x: "line-height:76px;letter-spacing:-2px" })}<div style="height:14px"></div>${inner}</div>`;
writeFileSync(`${OUT}/10-live-activity-round2.html`, page("Live Activity, round 2 (native styling)", "One surface, one big phrase (\"Off at 9:00 PM\"), a progress line with the skyling as the knob (its place is how far through you are), then \"Then: ...\" smaller. Heights stay under Apple's 160 pt.",
  `<div class=row>
    ${stage("Lock Screen: a shift at 2:30 PM, then the end moment", lockWall(laBanner(SH) + doneLA(), "2:30"), "The second banner replaces the first when the shift ends (9:05 PM) and stays until the star is caught.")}
    ${stage("Lock Screen: a class at 10:20 AM", lockWall(laBanner(CL), "10:20"), "The same pattern for a class.")}
    <div class="col" style="gap:20px">
      ${stage("Island: compact (shift)", phoneTop(islCompact("ray", "sip", min(14, 30), "Off 9 PM"), 62), "Skyling left, a clock time right.")}
      ${stage("Island: compact (class)", phoneTop(islCompact("ray", "read", min(10, 20), "Til 10:50"), 62), "")}
      ${stage("Island: expanded (shift)", phoneTop(islExpanded(SH), 190), "The island is system black.")}
      ${stage("Island: minimal", phoneTop(isl(`<div class="flex ac" style="height:36.67px;width:36.67px;justify-content:center">${sk15("ray", "sip", min(14, 30))}</div>`, 36.67, 36.67, 18.3), 62), "")}
    </div></div>`, 1260));
