import { createRoot } from "react-dom/client";
import { DayClock } from "@/components/day-clock/day-clock";
import type { ClockData, ClockItem } from "@/lib/day-clock";

const it = (id: string, title: string, icon: string, cat: ClockItem["cat"], start: number, end: number | null, extra: Partial<ClockItem> = {}): ClockItem => ({
  id, kind: end ? "block" : "due", cat, icon, title, start, end, allDay: false, href: "/x", source: "Sample", subtitle: null, ...extra,
});
const h = (hh: number, mm = 0) => hh * 60 + mm;
export function sample(clash: boolean): ClockData {
  const items: ClockItem[] = [
    it("calc", "Calculus", "📚", "class", h(10), h(10, 50), { origin: "event" }),
    it("chem", "Chemistry", "🧪", "class", h(11, 30), h(12, 20), { origin: "event" }),
    ...(clash ? [it("study", "Study group", "👥", "other", h(12, 30), h(13, 30), { origin: "event" })] : []),
    it("shift", "Target shift", "💼", "work", h(13), h(21), { origin: "shift" }),
    it("lab", "Lab report", "📄", "due", h(23, 59), null, { origin: "assignment", ref: "a1" }),
    it("lab2", "Chem lab", "🧪", "class", 1440 + h(9), 1440 + h(10, 50), { origin: "event" }),
  ];
  const days = [0, 1, 2, 3, 4, 5, 6].map((o) => ({ offset: o, date: `2026-12-${String(8 + o).padStart(2, "0")}`, short: ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Mon"][o], long: "" }));
  return { tz: "America/New_York", today: "2026-12-08", base: Date.UTC(2026, 11, 8, 5), days, items, steps: null, sleepHours: null, spentTodayCents: null, empty: false };
}
const q = new URLSearchParams(location.search);
const w = +(q.get("w") ?? 364), hgt = +(q.get("h") ?? 382);
const root = document.getElementById("root")!;
root.style.cssText = `width:${w}px;height:${hgt}px;position:relative;overflow:hidden;border-radius:22px`;
(window as any).__handle = null;
createRoot(root).render(
  <div className="dc-today lf-desk-window" data-view="box" style={{ width: w, height: hgt }}>
    <div className="lf-desk-body" style={{ width: w, height: hgt }}>
      <DayClock data={sample(q.get("clash") === "1")} mode="full" companion={q.get("c") ?? "sky"} bleed panel onControls={(hd) => ((window as any).__handle = hd)} />
    </div>
  </div>,
);
