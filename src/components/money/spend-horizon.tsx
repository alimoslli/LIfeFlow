import { Money } from "@/components/ui/surface";
import { MySkyling } from "@/components/skylings/sprite";
import type { CameAndWent } from "@/server/services/finance/came-and-went";
import "./money-sky.css";

/**
 * Came in above the horizon with the skyling as the sun, Spent as its reflection in the water, then one plain line
 * (owner's yes, 2026-12-06). The sun's height and the reflection's depth are a feeling, not a chart: both numbers are
 * always text, and the line and its note come from the service (`cameAndWent`), never from here. Still pictures: nothing
 * moves except the skyling's own idle, which is its usual drawing.
 */
export function SpendHorizon({ cameIn, spent, view, filtered }: { cameIn: number; spent: number; view: CameAndWent; filtered: boolean }) {
  // 6 px above the line when a little came in, up to 48 px when it is the bigger side; nothing landed: standing on the line, whole
  // (owner's audit, 2026-12-08: the sun half behind the rule read as unfinished)
  const lift = view.landed ? Math.round(6 + 42 * view.sun) : 4;
  const dive = Math.round(10 + 40 * view.depth);
  return (
    <section aria-label="Spent and came in" className="ms-scene" data-testid="spend-horizon">
      <div className="ms-sky" style={{ "--lift": `${lift}px` } as React.CSSProperties}>
        <span className="ms-sky-glow" aria-hidden />
        <div className="ms-words">
          <p className="ms-lab">Came in{filtered ? " (filtered)" : ""}</p>
          <Money cents={cameIn} className="ms-big block" />
        </div>
        <MySkyling className="ms-sun" />
      </div>
      <div className="ms-horizon" aria-hidden />
      <div className="ms-sea" style={{ "--dive": `${dive}px` } as React.CSSProperties}>
        <div className="ms-words">
          <Money cents={spent} className="ms-big block" />
          <p className="ms-lab">Spent{filtered ? " (filtered)" : ""}</p>
        </div>
        <MySkyling still className="ms-reflection" />
      </div>
      <p className="ms-feel" data-testid="came-and-went-line">
        {view.line}
      </p>
      <p className="mt-1 text-[0.8125rem] text-text-2">{view.note}</p>
    </section>
  );
}
