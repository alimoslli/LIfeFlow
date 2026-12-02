import { addDaysStr } from "./dates";

/**
 * The card "4 shifts this week. Put them on your sky?" (sees-your-screen, owner 2026-12-02), as plain data: what was read off a circled part
 * of the screen becomes one row per thing, the person fixes or drops rows, and only the kept rows go back to the server (screen-pin.ts).
 * Pure, so the rows, the words and the round trip are tested without a screen.
 */

type DueKind = "assignment" | "exam" | "quiz" | "project" | "reading" | "lab" | "discussion" | "other";
/** What the reader answered (src/server/services/schedule-photo.ts ScheduleProposal), as the browser receives it. */
export type Proposal = {
  classes: { name: string; days: number[]; startTime: string; endTime: string; location?: string | null; already?: string | null }[];
  jobs: {
    name: string;
    weekly?: { days: number[]; startTime: string; endTime: string }[];
    shifts?: { date: string; startTime: string; endTime: string; already?: string | null }[];
  }[];
  deadlines?: { title: string; courseName?: string | null; kind?: DueKind; dueDate: string; dueTime?: string | null; already?: string | null }[];
};

export type PinRow = {
  id: string;
  kind: "class" | "weekly" | "shift" | "due";
  keep: boolean;
  /** Words when this is already saved ("already on your sky: ..."): the row says so and is never kept or saved again. */
  already?: string;
  /** The class, the thing that is due, or the job (its name is `job`). */
  name: string;
  job?: string;
  course?: string | null;
  location?: string | null;
  days?: number[];
  date?: string;
  start?: string;
  end?: string;
  dueKind?: DueKind;
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function rowsFromProposal(p: Proposal): PinRow[] {
  const rows: PinRow[] = [];
  p.classes.forEach((c, i) =>
    rows.push({
      id: `c${i}`,
      kind: "class",
      keep: !c.already,
      already: c.already ?? undefined,
      name: c.name,
      days: c.days,
      start: c.startTime,
      end: c.endTime,
      location: c.location ?? null,
    }),
  );
  p.jobs.forEach((j, i) => {
    (j.weekly ?? []).forEach((w, k) =>
      rows.push({ id: `w${i}.${k}`, kind: "weekly", keep: true, name: j.name, job: j.name, days: w.days, start: w.startTime, end: w.endTime }),
    );
    (j.shifts ?? []).forEach((s, k) =>
      rows.push({
        id: `s${i}.${k}`,
        kind: "shift",
        keep: !s.already,
        already: s.already ?? undefined,
        name: j.name,
        job: j.name,
        date: s.date,
        start: s.startTime,
        end: s.endTime,
      }),
    );
  });
  (p.deadlines ?? []).forEach((d, i) =>
    rows.push({
      id: `d${i}`,
      kind: "due",
      keep: !d.already,
      already: d.already ?? undefined,
      name: d.title,
      course: d.courseName ?? null,
      date: d.dueDate,
      start: d.dueTime ?? undefined,
      dueKind: d.kind ?? "assignment",
    }),
  );
  return rows;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a row, as fixed by the person, is whole enough to save: a name, a real time or two, a real date. */
export function rowOk(r: PinRow): boolean {
  if (!r.name.trim()) return false;
  if (r.kind === "due") return !!r.date && DATE.test(r.date) && (!r.start || TIME.test(r.start));
  if (!r.start || !r.end || !TIME.test(r.start) || !TIME.test(r.end)) return false;
  return r.kind === "shift" ? !!r.date && DATE.test(r.date) : !!r.days?.length;
}

/** The kept rows, grouped back the way the server saves them (jobs by name). Rows that are not whole are left out. */
export function keptFromRows(rows: PinRow[]) {
  const kept = rows.filter((r) => r.keep && !r.already && rowOk(r));
  const jobs = new Map<
    string,
    { name: string; weekly: { days: number[]; startTime: string; endTime: string }[]; shifts: { date: string; startTime: string; endTime: string }[] }
  >();
  for (const r of kept) {
    if (r.kind !== "weekly" && r.kind !== "shift") continue;
    const key = (r.job ?? r.name).trim();
    const j = jobs.get(key) ?? { name: key, weekly: [], shifts: [] };
    if (r.kind === "weekly") j.weekly.push({ days: r.days!, startTime: r.start!, endTime: r.end! });
    else j.shifts.push({ date: r.date!, startTime: r.start!, endTime: r.end! });
    jobs.set(key, j);
  }
  return {
    classes: kept
      .filter((r) => r.kind === "class")
      .map((r) => ({ name: r.name.trim(), days: r.days!, startTime: r.start!, endTime: r.end!, location: r.location ?? null })),
    jobs: [...jobs.values()],
    deadlines: kept
      .filter((r) => r.kind === "due")
      .map((r) => ({
        title: r.name.trim(),
        courseName: r.course?.trim() || null,
        kind: r.dueKind ?? "assignment",
        dueDate: r.date!,
        dueTime: r.start || null,
      })),
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "4 shifts this week. Put them on your sky?" (this week only when every kept thing has a date in the next 7 days). */
export function pinHeadline(rows: PinRow[], today: string): string {
  const kept = rows.filter((r) => r.keep);
  if (!kept.length) return rows.length && rows.every((r) => r.already) ? "That's already on your sky." : "Nothing to put on your sky.";
  const kinds = new Set(kept.map((r) => r.kind));
  const noun =
    kinds.size === 1
      ? kept[0].kind === "shift"
        ? plural(kept.length, "shift")
        : kept[0].kind === "weekly"
          ? plural(kept.length, "weekly shift")
          : kept[0].kind === "class"
            ? plural(kept.length, "class", "classes")
            : plural(kept.length, "due date")
      : plural(kept.length, "thing");
  const last = addDaysStr(today, 6);
  const week = kept.every((r) => (r.kind === "shift" || r.kind === "due") && !!r.date && r.date >= today && r.date <= last);
  return `${noun}${week ? " this week" : ""}. Put ${kept.length === 1 ? "it" : "them"} on your sky?`;
}

export const hm12 = (t?: string | null) => {
  if (!t || !TIME.test(t)) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
export const dayLabel = (d?: string) => {
  if (!d || !DATE.test(d)) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
};
export const daysLabel = (days: number[] = []) =>
  [...days]
    .sort((a, b) => a - b)
    .map((x) => DAYS[x])
    .join(" ");

/** One row's words: "Campus Coffee", "Thu, Dec 3, 4:00 PM to 9:00 PM". */
export function rowWords(r: PinRow): { title: string; detail: string } {
  const w = plainWords(r);
  return r.already ? { ...w, detail: `Already on your sky. ${w.detail}` } : w;
}
function plainWords(r: PinRow): { title: string; detail: string } {
  if (r.kind === "class") return { title: r.name, detail: `${daysLabel(r.days)} ${hm12(r.start)} to ${hm12(r.end)}`.trim() };
  if (r.kind === "weekly") return { title: r.job ?? r.name, detail: `every ${daysLabel(r.days)}, ${hm12(r.start)} to ${hm12(r.end)}` };
  if (r.kind === "shift") return { title: r.job ?? r.name, detail: `${dayLabel(r.date)}, ${hm12(r.start)} to ${hm12(r.end)}` };
  return { title: r.name, detail: [r.course, `${dayLabel(r.date)}${r.start ? `, ${hm12(r.start)}` : ""}`].filter(Boolean).join(" · ") };
}
