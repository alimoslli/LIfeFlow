import Image from "next/image";
import Link from "next/link";
import { formatIn, localDateOf } from "@/lib/dates";
import type { HqWork, WorkItem } from "@/server/services/hq-work";
import { faceOf, ROOM_TITLE } from "./people";

/** When, in his time zone: just the time today, the day and time before that. */
function when(at: string, tz: string, now: Date) {
  const d = new Date(at);
  return formatIn(d, tz, localDateOf(d, tz) === localDateOf(now, tz) ? "h:mm a" : "EEE h:mm a");
}

/** The small row under Needs you: what's moving, in counts from the same records the sheet lists. */
export function movingLine(w: HqWork): string {
  const parts = [
    w.moving.length ? `${w.moving.length} moving` : null,
    w.waiting.length ? `${w.waiting.length} ${w.waiting.length === 1 ? "waits" : "wait"} on you` : null,
    w.doneToday.length ? `${w.doneToday.length} done today` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Nothing's moving right now";
}

/**
 * The work list (ONE-SCREEN.md, a sheet from "What's moving"): what waits on him, what's moving and what got done today,
 * from the real missions and cards, a few lines each, the full board one door away. Nothing here changes anything.
 */
export function WorkList({ work, now }: { work: HqWork; now: Date }) {
  const { moving, waiting, doneToday, tz } = work;
  return (
    <div className="hq-work">
      <h2 id="work-title" className="hq-h1 hq-sheet-h">
        What&apos;s moving
      </h2>
      <Section title="Waiting on you" items={waiting} tz={tz} now={now} empty="Nothing for you right now." />
      <Section title="Moving now" items={moving} tz={tz} now={now} empty="Nobody's on anything right now." />
      <Section title="Done today" items={doneToday} tz={tz} now={now} empty="Nothing finished yet today." done />
      <Link href="/admin/work" className="hq-work-more">
        See the full board
      </Link>
    </div>
  );
}

function Section({ title, items, tz, now, empty, done }: { title: string; items: WorkItem[]; tz: string; now: Date; empty: string; done?: boolean }) {
  const id = `work-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section className="hq-work-section" aria-labelledby={id}>
      <h3 id={id} className="hq-h2">
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="hq-small mt-2">{empty}</p>
      ) : (
        <ul className="hq-work-list">
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`} className="hq-card hq-work-item">
              <Image src={faceOf(it.from)!} alt="" width={40} height={40} className="hq-face hq-work-face" />
              <span className="min-w-0">
                <span className="hq-h2 block">{it.title}</span>
                <span className="hq-small block">
                  {ROOM_TITLE[it.from]}
                  {it.kind === "card" ? " · asks for your answer" : it.line ? ` · ${it.line}` : ""}
                  {` · ${done ? "done " : ""}${when(it.at, tz, now)}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
