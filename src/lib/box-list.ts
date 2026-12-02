import type { ClockItem } from "@/lib/day-clock";

/**
 * The short list under LifeFlow for Mac's closed wheel (owner, 2026-12-02: "the next thing plus up to 2 more due today, each
 * with a tick box"). Pure and from the clock's own saved items, so what it says is what the wheel and the line say.
 *  - Row one is Today's next thing (the same one the app's note names), ticked off right there when it is a to-do, an assignment
 *    or a hand-in; a class, a shift or a meeting has no tick (nothing to tick), only its time.
 *  - Then up to two more things due today that can be ticked, in the order they are due, never one already done.
 * Never more than `BOX_ROWS`: not too much, not too little (docs/desktop/SPEC.md).
 */
export const BOX_ROWS = 3;

export type BoxRow = {
  id: string;
  title: string;
  /** Plain words for when: "2:00 PM", "Due 11:59 PM", "Due today". */
  when: string;
  /** Can be ticked from here (the same action the stop's card runs). */
  tickable: boolean;
  isNext: boolean;
  item: ClockItem | null;
};

const fmt = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return `${h % 12 || 12}:${mm} ${h < 12 ? "AM" : "PM"}`;
};

const canTick = (it: ClockItem) => (it.origin === "task" || it.origin === "reminder" || it.origin === "assignment" || !!it.handIn) && !!it.ref && !it.done;

const whenOf = (it: ClockItem) => (it.allDay ? (it.kind === "due" ? "Due today" : "All day") : it.kind === "due" ? `Due ${fmt(it.start)}` : fmt(it.start));

/** `nextKey` is the agenda key of Today's next thing (the app's note), `nextText` its words when the clock doesn't hold it. */
export function boxRows(items: ClockItem[], nextKey: string | null, nextText: string | null): BoxRow[] {
  const today = items.filter((it) => !it.someday && it.start >= 0 && it.start < 1440 && !it.done);
  const rows: BoxRow[] = [];
  const first = nextKey ? items.find((it) => it.id === nextKey && !it.done) : undefined;
  if (first) rows.push({ id: first.id, title: first.title, when: whenOf(first), tickable: canTick(first), isNext: true, item: first });
  else if (nextText)
    rows.push({ id: "next", title: nextText.replace(/^(Next|Tomorrow|Later):\s*/i, "").split(/ · /)[0], when: "", tickable: false, isNext: true, item: null });
  const more = today
    .filter((it) => canTick(it) && it.id !== first?.id)
    .sort((a, b) => a.start - b.start)
    .slice(0, BOX_ROWS - rows.length);
  for (const it of more) rows.push({ id: it.id, title: it.title, when: whenOf(it), tickable: true, isNext: false, item: it });
  return rows;
}
