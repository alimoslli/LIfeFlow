import { writeFileSync } from "fs";
import { skyling, icon16, icon12, skyCss, water, horizonLine, stars, min, skyAt, css, SUN, type CompanionKey, type Pose } from "./lib";
import { page, T, stage } from "./pages";
const OUT = process.argv[2];

const face = (key: CompanionKey, pose: Pose, minute: number, cell = 1.5, gray = false) =>
  `<div style="${gray ? "filter:grayscale(1) brightness(1.6) contrast(1.05)" : ""}">${skyling(key, pose, minute, cell, [4, 6, 16, 12], 0, false)}</div>`;

/* ---------- small widget ---------- */
type Small = { minute: number; key: CompanionKey; pose: Pose; icon: string; title: string; time: string; soft: string; star?: boolean; label: string };
function small(o: Small) {
  const wc = water(o.minute);
  const skyH = 76;
  return `<div data-bg="${wc}" style="position:relative;width:158px;height:158px;border-radius:22px;overflow:hidden;background:${wc};box-shadow:0 8px 22px rgba(0,0,0,.28)">
    <div style="position:absolute;inset:0 0 82px 0;background:${skyCss(o.minute)}">${stars(o.minute, 158, skyH)}</div>
    <div style="position:absolute;left:0;right:0;top:${skyH}px;height:2px;background:${horizonLine(o.minute)}"></div>
    <div style="position:absolute;left:12px;top:${skyH - 20 * 3 + 3}px">${skyling(o.key, o.pose, o.minute, 3, [4, 3, 16, 20], 0, false)}</div>
    ${o.star ? `<div data-bg="${wc}" style="position:absolute;right:8px;top:8px;background:${wc};border-radius:14px;padding:3px 8px 3px 4px;display:flex;align-items:center;gap:3px">${icon16("star", 16)}${T("w sb", 11, "Catch")}</div>` : ""}
    <div style="position:absolute;left:14px;right:10px;top:${skyH + 9}px;display:flex;flex-direction:column;gap:3px">
      <div class="flex ac" style="gap:6px">${icon12(o.icon, 24)}${T("w b", 15, o.title, "max-width:100px")}</div>
      ${T("w sb", 14, o.time)}${T("m", 11, o.soft)}
    </div></div>`;
}
const wallStrip = (inner: string) => `<div class="wall" style="padding:16px;border-radius:28px;display:inline-block">${inner}</div>`;
const S: Small[] = [
  { minute: min(9, 36), key: "ray", pose: "stretch", icon: "📚", title: "Calculus", time: "10:00 AM", soft: "in 24 min", label: "Morning, 9:36 AM: Ray stretches. Next is Calculus." },
  { minute: min(10, 20), key: "ray", pose: "read", icon: "🧪", title: "Chemistry", time: "11:30 AM", soft: "in 1 h 10 min", label: "In class, 10:20 AM: Ray reads. Next is the one after this class." },
  { minute: min(21, 5), key: "moon", pose: "stretch", icon: "📄", title: "Lab report", time: "Due 11:59 PM", soft: "in 2 h 54 min", star: true, label: "After a shift, 9:05 PM: Dreamy is up, a star waits to be caught (tap it)." },
  { minute: min(23, 45), key: "moon", pose: "sleep", icon: "🧪", title: "Chem lab", time: "Tomorrow 9:00 AM", soft: "first thing tomorrow", label: "Night, 11:45 PM: Dreamy sleeps. Tomorrow's first thing." },
];
writeFileSync(`${OUT}/03-small-widget.html`, page("Small home-screen widget (158 x 158 pt)", "The skyling stands in the real sky for the hour, doing what your day is doing. Under the horizon: the next thing, its clock time, and a soft \"in 24 min\" after it. No arc, no wheel.",
  `<div class=row>${S.map((s) => stage("", wallStrip(small(s)), s.label)).join("")}</div>
   <div class=cap style="max-width:760px">Tapping the widget opens Today. The \"Catch\" chip appears only while a real star is waiting and opens Today where it is claimed. Which skyling stands there: the person's own (here \"Changes with the sky\": Ray by day, Dreamy after 9 PM).</div>`, 1000));

/* ---------- large widget ---------- */
function large(clash: boolean) {
  const minute = min(12, 10);
  const W = 338, H = 354, P = 16, skyH = 90;
  const wc = clash ? "#2c3a52" : water(minute);
  const skyBg = clash ? "linear-gradient(180deg,#6f7c92,#a9b4c4)" : skyCss(minute);
  const slotsAll: { icon: string; t: string; done?: boolean }[] = clash
    ? [{ icon: "📚", t: "10 AM", done: true }, { icon: "🧪", t: "11:30", done: true }, { icon: "me", t: "" }, { icon: "👥", t: "12:30" }, { icon: "💼", t: "1 PM" }, { icon: "📄", t: "11:59 PM" }]
    : [{ icon: "📚", t: "10 AM", done: true }, { icon: "🧪", t: "11:30", done: true }, { icon: "me", t: "" }, { icon: "💼", t: "1 PM" }, { icon: "📄", t: "11:59 PM" }];
  const sw = (W - 2 * P) / slotsAll.length;
  const slots = slotsAll
    .map((s, i) => {
      const left = P + i * sw;
      if (s.icon === "me")
        return `<div style="position:absolute;left:${left + (sw - 48) / 2}px;top:${skyH - 18 * 3}px">${skyling("ray", clash ? "surprised" : "idle", minute, 3, [4, 5, 16, 18], 0, false)}</div>`;
      return `<div style="position:absolute;left:${left}px;width:${sw}px;top:${skyH - 30}px;display:flex;justify-content:center;opacity:${s.done ? 0.6 : 1}">${icon12(s.icon, 24)}${s.done ? `<div style="position:absolute;right:${(sw - 24) / 2 - 4}px;top:14px">${icon12("✅", 12)}</div>` : ""}</div>
        <div class="t m" style="position:absolute;left:${left}px;width:${sw}px;top:${skyH + 4}px;text-align:center;font-size:11px;overflow:visible">${s.t}</div>`;
    })
    .join("");
  let rain = "";
  if (clash) for (let i = 0; i < 26; i++) rain += `<i style="position:absolute;left:${(i * 37) % W}px;top:${(i * 23) % 56}px;width:2px;height:8px;background:rgba(235,242,255,.7)"></i>`;
  const next = clash ? { icon: "👥", t: "Study group", when: "12:30 PM · in 20 min" } : { icon: "💼", t: "Target shift", when: "1:00 PM · in 50 min" };
  const nextRow = `<div class="flex ac jb" style="position:absolute;left:${P}px;right:${P}px;top:${skyH + 24}px;height:48px">
      <div class="flex ac" style="gap:10px;min-width:0">${icon12(next.icon, 24)}<div class="col" style="gap:3px;min-width:0">${T("g sb", 11, "NEXT")}${T("w b", 15, next.t)}${T("m", 13, next.when)}</div></div>
      <div data-bg="#3f5f95" style="width:84px;height:44px;border-radius:22px;background:#3f5f95;display:flex;align-items:center;justify-content:center;gap:6px">${face("ray", "talk", minute, 1.5)}${T("w b", 13, "Talk")}</div></div>`;
  const todos = [
    ["Email Prof. Lee", "Today"],
    ["Print lab report", "Today"],
    ["Return library book", "Wed"],
  ];
  const rows = todos
    .map(
      ([a, b]) => `<div data-bg="#3a4a64" style="height:44px;border-radius:14px;background:rgba(255,255,255,.1);display:flex;align-items:center;gap:0">
        <div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;outline:1px dashed rgba(255,255,255,.35);outline-offset:-1px;border-radius:14px;flex:none">${icon16("box", 32)}</div>
        <div style="flex:1;min-width:0;padding-left:4px">${T("w sb", 15, a)}</div><div style="padding-right:12px">${T("m", 13, b)}</div></div>`,
    )
    .join("");
  const clashPanel = `<div data-bg="#3a4a64" style="border-radius:16px;background:rgba(255,255,255,.1);padding:12px 14px;display:flex;flex-direction:column;gap:3px">${T("w b", 15, "Study group overlaps your shift")}${T("m", 13, "12:30 to 1:30 PM and 1:00 to 9:00 PM")}</div>
     <div data-bg="#ffd77a" style="margin-top:8px;height:44px;border-radius:22px;background:#ffd77a;display:flex;align-items:center;justify-content:center">${T("", 17, "Fix it", "color:#262320;font-weight:700")}</div>`;
  return `<div data-bg="${wc}" style="position:relative;width:${W}px;height:${H}px;border-radius:22px;overflow:hidden;background:${wc};box-shadow:0 8px 22px rgba(0,0,0,.28)">
    <div style="position:absolute;left:0;right:0;top:0;height:${skyH}px;background:${skyBg}">${clash ? rain : stars(minute, W, skyH)}</div>
    <div style="position:absolute;left:0;right:0;top:${skyH}px;height:2px;background:${clash ? "#c8d1de" : horizonLine(minute)}"></div>
    ${slots}
    ${clash ? "" : `<div data-bg="${wc}" style="position:absolute;right:12px;top:10px;background:${wc};border-radius:14px;padding:3px 9px 3px 5px;display:flex;align-items:center;gap:4px">${icon16("star", 16)}${T("w sb", 11, "Catch your star")}</div>`}
    ${nextRow}
    <div style="position:absolute;left:${P}px;right:${P}px;top:${skyH + 82}px;display:flex;flex-direction:column;gap:${clash ? 0 : 6}px">${clash ? clashPanel : rows}</div>${clash ? "" : `<div style="position:absolute;left:${P + 4}px;top:${H - 28}px">${T("m", 11, "2 more things later today")}</div>`}</div>`;
}
writeFileSync(`${OUT}/04-large-widget.html`, page("Large home-screen widget (338 x 354 pt)", "The skyling and the sky on top; the day is a flat line of pixel icons along the horizon, in order, with the skyling standing between what is done and what is next. Below: Next, a Talk button, and three to-dos with 44 pt tick boxes. When something clashes, the sky turns grey and rainy and there is one button.",
  `<div class=row>
    ${stage("A calm moment, 12:10 PM", `<div class=wall style="padding:16px;border-radius:30px">${large(false)}</div>`, "Done work is dimmed and ticked. The star chip shows only when a star is waiting. The dashed squares are the 44 x 44 pt tick targets (drawn for review only). \"Talk\" opens a voice chat with the skyling.")}
    ${stage("A clash, rainy", `<div class=wall style="padding:16px;border-radius:30px">${large(true)}</div>`, "Study group and the shift overlap. The skyling looks surprised, one button says Fix it (it opens the fix with Undo, the same as the cloud's \"Fix it\"). Rain only when there is something real to say.")}
  </div>`, 900));

/* ---------- Lock Screen inline + rectangular ---------- */
const inline = (minute: number, key: CompanionKey, pose: Pose, text: string) =>
  `<div data-bg="#2d4a7c" class="flex ac" style="width:234px;height:26px;gap:6px;justify-content:center">${face(key, pose, minute, 1.5, true)}${T("w sb", 14, text)}</div>`;
const rect = (minute: number, key: CompanionKey, pose: Pose, l1: string, l2: string, l3: string) =>
  `<div data-bg="#5f5c88" style="width:160px;height:72px;border-radius:18px;background:rgba(255,255,255,.2);padding:8px 10px;display:flex;flex-direction:column;gap:3px;justify-content:center">
    <div class="flex ac" style="gap:6px">${face(key, pose, minute, 1.5, true)}${T("w b", 14, l1, "max-width:100px")}</div>${T("w", 12, l2)}${T("w", 12, l3, "opacity:.9")}</div>`;
const lockMock = (clock: string, inl: string, rects: string[], note: string) =>
  `<div><div class="wall" style="width:393px;height:430px;border-radius:40px;padding:44px 16px;position:relative;display:flex;flex-direction:column;align-items:center">
    ${T("m", 16, "Tuesday, December 8")}<div style="height:6px"></div>${inl}<div style="height:2px"></div>
    ${T("w b", 76, clock, "line-height:1.05")}<div style="height:30px"></div>
    <div class="flex" style="gap:10px">${rects.join("")}</div></div><div class=cap>${note}</div></div>`;
writeFileSync(`${OUT}/05-lock-screen-widgets.html`, page("Lock Screen widgets: inline (234 x 26 pt) and rectangular (160 x 72 pt)", "Clock times people understand, the skyling's face where it fits. The Lock Screen draws widgets in one tint, so the face is shown here as the white version.",
  `<div class=row>
    ${lockMock("10:20", inline(min(10, 20), "ray", "read", "Chemistry at 11:30 AM"), [rect(min(10, 20), "ray", "read", "Calculus", "Until 10:50 AM", "Then Chemistry 11:30"), rect(min(10, 20), "ray", "idle", "Today", "3 left to do", "Next: shift 1:00 PM")], "In class: inline says what is next; the box says the class and what follows.")}
    ${lockMock("9:41", inline(min(21, 41), "moon", "idle", "Lab report due 11:59 PM"), [rect(min(21, 41), "moon", "idle", "Lab report", "Due 11:59 PM", "Tomorrow: Chem lab"), rect(min(21, 41), "moon", "sleep", "Tomorrow", "Chem lab 9:00 AM", "Then Calculus 10:00")], "At night: what is still due and tomorrow's first thing. Dreamy sleeps in the second box.")}
  </div>`, 940));

// Contrast and fit checks run in check.mjs against the generated pages.
