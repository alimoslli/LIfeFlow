"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DayClock, flipClockItem } from "@/components/day-clock/day-clock";
import type { ClockUi, DayClockHandle } from "@/components/day-clock/engine";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { celebrate } from "@/components/motion/burst";
import { cheerSkylings } from "@/components/skylings/night";
import { toast } from "@/components/ui/toaster";
import { BOX_ROWS, boxRows, type BoxRow } from "@/lib/box-list";
import type { ClockData } from "@/lib/day-clock";
import type { TodayMode } from "@/lib/theme";
import { isAppPath } from "@/lib/app-routes";
import { desktop } from "./bridge";
import { useMoments } from "./use-moments";
import { usePanelIdle } from "./use-panel-idle";
import "./desktop.css";

/** The box's window in points: a macOS large widget, 364 x 382 (Apple's HIG table; desktop/src/geometry.cjs WIDGET_SIZES.large). One size. */
export const BOX_PX: [number, number] = [364, 382];

/**
 * "My day box" (owner, 2026-12-02, ADR 0036): ONE small window that is the app's own Today wheel and opens into its timeline,
 * the same component, data and actions as Today (DayClock). It moves only by deliberate things (docs/desktop/SPEC.md): the arrow
 * buttons (an hour on the wheel, a day on the line), a tap on a day's name, the left and right keys, a press and drag, and a
 * sideways two-finger swipe after a click. A pointer passing over it or a vertical scroll never moves anything. Back to the
 * wheel is always the same button, top left (Esc is the same, a card first). Under the closed wheel: the next thing and up to two
 * more due today, each with a tick box. The window itself is moved by the system (a drag region on its frame), not by this page.
 */
export function DesktopClock({
  data,
  next,
  mode,
  companion,
}: {
  data: ClockData;
  next: { text: string; href: string; key?: string } | null;
  mode: TodayMode;
  companion?: string | null;
}) {
  useMoments();
  usePanelIdle();
  const router = useRouter();
  const [w, h] = BOX_PX;
  const ctl = useRef<DayClockHandle | null>(null);
  const [ui, setUi] = useState<ClockUi>({ state: "clock", card: false, turned: false, day: 0, first: false, last: false });
  // "Open in LifeFlow": the person's browser, at that place (the window never navigates away from its own page)
  const open = (href: string) => {
    if (desktop() && isAppPath(href)) desktop()!.openInBrowser(href);
    else router.push(href);
  };
  // anything saved in the skyling's window (chat or voice) shows here at once; changes made on the web arrive by the moments feed or on focus
  useEffect(() => desktop()?.onChanged(() => router.refresh()), [router]);

  const open0 = ui.state !== "clock";
  const days = ui.state === "timeline";
  return (
    <main className="lf-desk-window" data-view="box" data-testid="desktop-box" style={{ width: w, height: h }}>
      <div className="dc-today lf-desk-body">
        <DayClock
          data={data}
          mode={mode}
          companion={companion}
          bleed
          panel
          onOpenStop={open}
          undoable
          onControls={(h) => (ctl.current = h)}
          onUi={setUi}
          bar={
            <header className="lf-desk-bar" data-testid="desktop-bar">
              <div className="lf-desk-left">
                {open0 && (
                  <button
                    type="button"
                    className="lf-desk-btn lf-desk-back"
                    data-testid="desktop-back"
                    aria-label="Back to the wheel"
                    title="Back to the wheel (Esc)"
                    onClick={() => ctl.current?.setOpen(false)}
                  >
                    <PixelIcon name="back" className="h-4 w-4" />
                    <span>Back</span>
                  </button>
                )}
              </div>
              <div className="lf-desk-drag" data-testid="desktop-drag" />
              <div className="lf-desk-right">
                <button
                  type="button"
                  className="lf-desk-btn lf-desk-icon"
                  data-testid="desktop-earlier"
                  aria-label={days ? "Previous day" : "An hour earlier"}
                  title={days ? "Previous day (Left arrow)" : "An hour earlier (Left arrow)"}
                  disabled={days && ui.first}
                  onClick={() => ctl.current?.step(-1)}
                >
                  <PixelIcon name="back" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="lf-desk-btn lf-desk-icon"
                  data-testid="desktop-later"
                  aria-label={days ? "Next day" : "An hour later"}
                  title={days ? "Next day (Right arrow)" : "An hour later (Right arrow)"}
                  disabled={days && ui.last}
                  onClick={() => ctl.current?.step(1)}
                >
                  <PixelIcon name="back" className="h-4 w-4 -scale-x-100" />
                </button>
                <button
                  type="button"
                  aria-label="Hide my day box"
                  title="Hide my day box"
                  onClick={() => desktop()?.hide()}
                  className="lf-desk-btn lf-desk-icon lf-desk-close"
                  data-testid="desktop-close"
                >
                  <PixelIcon name="close" className="h-4 w-4" />
                </button>
              </div>
            </header>
          }
        >
          <BoxList data={data} next={next} open={open} ctl={ctl} />
        </DayClock>
      </div>
      {/* the frame: the system moves the window by these (a native drag region, no scripting in the loop) */}
      <div className="lf-desk-edge" data-edge="left" data-testid="desktop-edge" />
      <div className="lf-desk-edge" data-edge="right" />
      <div className="lf-desk-edge" data-edge="bottom" />
    </main>
  );
}

/** How long a row ticked here stays, struck through, with its own Undo (no toast over the list). */
const UNDO_MS = 6000;

/** Under the closed wheel: the next thing and up to two more due today, each with a tick box (a star when it is ticked, and Undo in the row). */
function BoxList({
  data,
  next,
  open,
  ctl,
}: {
  data: ClockData;
  next: { text: string; href: string; key?: string } | null;
  open: (href: string) => void;
  ctl: React.RefObject<DayClockHandle | null>;
}) {
  const router = useRouter();
  const live = boxRows(data.items, next?.key ?? null, next?.text ?? null);
  // ticked here a moment ago: the row stays where it was, struck through, with Undo, until it has been there a few seconds
  const [done, setDone] = useState<{ row: BoxRow; at: number }[]>([]);
  const timers = useRef(new Map<string, number>());
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((x) => window.clearTimeout(x));
  }, []);
  const forget = (id: string) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setDone((d) => d.filter((x) => x.row.id !== id));
  };

  // the live rows, with the ticked ones put back where they were (the server's answer has already taken them away)
  const rows: { row: BoxRow; ticked: boolean }[] = live.filter((r) => !done.some((d) => d.row.id === r.id)).map((row) => ({ row, ticked: false }));
  for (const d of [...done].sort((a, b) => a.at - b.at)) rows.splice(Math.min(d.at, rows.length), 0, { row: d.row, ticked: true });
  const shown = rows.slice(0, BOX_ROWS);

  async function tick(row: BoxRow, index: number, el: HTMLElement) {
    const it = row.item;
    if (!it?.ref) return;
    const at = el.getBoundingClientRect();
    setDone((d) => [...d, { row, at: index }]);
    window.clearTimeout(timers.current.get(row.id));
    timers.current.set(
      row.id,
      window.setTimeout(() => forget(row.id), UNDO_MS),
    );
    const r = await flipClockItem(it);
    if (r?.ok) {
      celebrate(at, "small");
      cheerSkylings();
    } else {
      forget(row.id);
      toast(r?.error ?? "That didn't save. Try again.", { tone: "danger" });
      router.refresh();
    }
  }
  async function undo(row: BoxRow) {
    const it = row.item;
    forget(row.id);
    if (!it) return;
    const back = await flipClockItem(it);
    if (!back?.ok) {
      toast(back?.error ?? "Couldn't undo.", { tone: "danger" });
      router.refresh();
    }
  }

  return (
    <section className="lf-desk-list" aria-label="Up next" data-testid="desktop-list">
      <div className="lf-desk-list-head">
        <span className="lf-desk-list-tag">Up next</span>
        <button
          type="button"
          className="lf-desk-btn lf-desk-icon"
          data-testid="desktop-open"
          aria-label="Open in LifeFlow"
          title="Open in LifeFlow"
          onClick={() => open("/")}
        >
          <PixelIcon name="open" className="h-4 w-4" />
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="lf-desk-empty" data-testid="desktop-next">
          Nothing planned yet
        </p>
      ) : (
        <ul className="lf-desk-rows">
          {shown.map(({ row, ticked }, index) => (
            <li key={row.id} className="lf-desk-row" data-testid="desktop-todo" data-next={row.isNext ? "" : undefined} data-done={ticked ? "" : undefined}>
              {row.tickable ? (
                <button
                  type="button"
                  className="lf-desk-tick"
                  aria-label={`Mark "${row.title}" done`}
                  aria-pressed={ticked}
                  disabled={ticked}
                  onClick={(e) => void tick(row, index, e.currentTarget)}
                >
                  <PixelIcon name={ticked ? "todo" : "box"} className="h-4 w-4" />
                </button>
              ) : (
                <span className="lf-desk-tick lf-desk-tick-none" aria-hidden>
                  <PixelIcon name="clock" className="h-4 w-4" />
                </span>
              )}
              <button
                type="button"
                className="lf-desk-rowtext"
                data-testid={row.isNext ? "desktop-next" : undefined}
                disabled={ticked}
                onClick={() => (row.item && ctl.current ? ctl.current.show(row.item.id) : open(next?.href ?? "/"))}
              >
                <span className="lf-desk-rowtitle">{row.title}</span>
                {!ticked && row.when && <span className="lf-desk-rowwhen">{row.when}</span>}
              </button>
              {ticked && (
                <button type="button" className="lf-desk-btn lf-desk-undo" data-testid="desktop-undo" onClick={() => void undo(row)}>
                  <PixelIcon name="undo" className="h-4 w-4" />
                  <span>Undo</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
