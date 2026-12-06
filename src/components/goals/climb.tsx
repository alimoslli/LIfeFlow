"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { weatherCloudStyle } from "@/components/skylings/cloud-tile";
import { MySkyling } from "@/components/skylings/sprite";
import { Sheet } from "@/components/ui/sheet";
import { climbCurve, curvePath, END_X, standAt } from "@/lib/goal-climb";
import "./goals.css";

/** One goal as the page draws it: plain data from the person's own record, and its details already rendered for the sheet. */
export type ClimbGoal = {
  key: string;
  name: string;
  /** 0 to 1, or null when the goal has no number to go by (the skyling then stands at the start) */
  share: number | null;
  /** the short word on the flag's cloud: the target ("$6,000", "12 books") or a date */
  flagWord: string;
  /** the plain line: what is done */
  said: string;
  /** and the quieter rest of it: what is left */
  left?: string;
  /** the right-hand words of a short path */
  aside: string;
  sheet: ReactNode;
};

const cloud = weatherCloudStyle(1, "tip");
const CLOUD_VARS = { "--cloud-day": cloud["--cloud-day"], "--cloud-night": cloud["--cloud-night"] } as CSSProperties;

function useSheet() {
  const [open, setOpen] = useState(false);
  // a saved form inside closes the sheet, as the other sheets do
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("lf:saved", close);
    return () => window.removeEventListener("lf:saved", close);
  }, [open]);
  return { open, show: () => setOpen(true), hide: () => setOpen(false) };
}

/**
 * The closest goal: a path from the horizon up to a flag on a cloud, drawn like the day's wheel. Gold where the skyling has been,
 * dots for what is left, the skyling standing where the real progress is. Tap it and its details come up as a sheet.
 */
export function GoalClimb({ goal, height }: { goal: ClimbGoal; height: number }) {
  const sheet = useSheet();
  const curve = climbCurve(height);
  const me = standAt(curve, goal.share ?? 0);
  const water = 46;
  return (
    <section
      aria-label="Closest goal"
      className="gl-sky"
      style={{ "--gl-h": `${height}px`, "--gl-water": `${water}px` } as CSSProperties}
      data-testid="goal-climb"
    >
      <div className="gl-field">
        <span className="gl-glow" aria-hidden style={{ left: `${me.at.x * 100}%` }} />
        <svg className="gl-path" viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none" aria-hidden>
          <path d={curvePath(curve, me.t, 1)} className="gl-dots" vectorEffect="non-scaling-stroke" />
          <path d={curvePath(curve, 0, me.t)} className="gl-gold" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="gl-cloud" style={{ ...CLOUD_VARS, left: `${END_X * 100}%`, top: curve[2].y - 8 }} aria-hidden>
          <span>{goal.flagWord}</span>
        </span>
        <PixelIcon name="flag" className="gl-flag" style={{ left: `calc(${END_X * 100}% + 6px)`, top: curve[2].y - 34 }} />
        <span className="gl-ray" style={{ left: `${me.at.x * 100}%`, top: me.at.y - 45 }} aria-hidden data-testid="goal-ray">
          <MySkyling className="h-12 w-12" />
        </span>
        <button type="button" onClick={sheet.show} className="gl-name" aria-label={`Details: ${goal.name}`}>
          <span className="gl-eyebrow">Closest</span>
          <span className="gl-big">{goal.name}</span>
        </button>
      </div>
      <div className="gl-horizon" aria-hidden />
      <div className="gl-water" style={{ minHeight: water }}>
        <button type="button" onClick={sheet.show} className="gl-words">
          <b>{goal.said}</b> {goal.left && <span>{goal.left}</span>}
        </button>
      </div>
      <Sheet open={sheet.open} onClose={sheet.hide} title={goal.name}>
        {goal.sheet}
      </Sheet>
    </section>
  );
}

/** Every other goal: one line of words and its own short path to a flag. Tap it and the skyling stands on it while its details are open. */
export function GoalLine({ goal, tight }: { goal: ClimbGoal; tight?: boolean }) {
  const sheet = useSheet();
  const share = goal.share;
  return (
    <li data-testid="goal-line" data-open={sheet.open} className={tight ? "gl-line gl-tight" : "gl-line"}>
      <button type="button" onClick={sheet.show} className="gl-line-btn" aria-label={`Details: ${goal.name}`}>
        <span className="gl-line-head">
          <b>{goal.name}</b>
          <span>{goal.aside}</span>
        </span>
        <span className="gl-track" aria-hidden style={{ "--gl-share": share ?? 0 } as CSSProperties}>
          <span className="gl-track-dots" />
          {share != null && <span className="gl-track-gold" />}
          {share != null && !sheet.open && <span className="gl-ball" />}
          {sheet.open && (
            <span className="gl-stand" data-testid="goal-line-ray">
              <MySkyling className="h-8 w-8" />
            </span>
          )}
          <PixelIcon name="flag" className="gl-track-flag" />
        </span>
      </button>
      <Sheet open={sheet.open} onClose={sheet.hide} title={goal.name}>
        {goal.sheet}
      </Sheet>
    </li>
  );
}
