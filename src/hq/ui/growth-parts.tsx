import { AI_TOOL_LABEL, SKILLS, STEP_HELP, STEP_LABEL, STORE_ITEMS, STORE_LABEL, STORE_STATE_LABEL } from "@/server/hq/growth";
import type { GrowthAiCheck, GrowthJourney, MoveRow, StepNumber } from "@/server/services/hq-growth";
import type { StoreRecord } from "@/server/hq/growth";
import { SectionHead } from "./home-parts";

/**
 * HQ's Growth page, top to bottom (owner, 2026-12-07). Each part only draws what the page read from HQ's records: a number with
 * its period, or "Not connected yet" with the one thing that connects it. Details sit one tap deeper in a native <details>.
 */

const num = (n: number) => n.toLocaleString("en-US");

function StepValue({ s }: { s: StepNumber }) {
  if (s.value != null)
    return (
      <>
        <span className="hq-step-big">{num(s.value)}</span>
        {s.what && <span className="hq-step-unit">{s.what}</span>}
      </>
    );
  if (s.connect) return <span className="hq-step-none">Not connected</span>;
  return <span className="hq-step-none">Waiting</span>;
}

export function Journey({ journey }: { journey: GrowthJourney }) {
  return (
    <section aria-labelledby="journey-title" data-testid="journey">
      <SectionHead id="journey-title" title="The journey" more="found to came back" />
      <ol className="hq-journey">
        {journey.steps.map((s, i) => (
          <li key={s.step} className="hq-step" data-step={s.step} data-live={s.value != null ? "" : undefined}>
            <details>
              <summary className="hq-step-sum">
                <span className="hq-step-n" aria-hidden>
                  {i + 1}
                </span>
                <span className="hq-step-name">
                  <b>{STEP_LABEL[s.step]}</b>
                  <small>{[STEP_HELP[s.step], s.value != null ? s.period : null].filter(Boolean).join(" · ")}</small>
                </span>
                <span className="hq-step-val">
                  <StepValue s={s} />
                </span>
              </summary>
              <div className="hq-step-more">
                {s.waiting && <p>{s.waiting}</p>}
                {s.detail.map((d) => (
                  <p key={d}>{d}</p>
                ))}
                {s.connect && <p>Not connected yet. {s.connect}</p>}
              </div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Moves({ moves }: { moves: MoveRow[] }) {
  return (
    <section aria-labelledby="moves-title" data-testid="moves">
      <SectionHead id="moves-title" title="The ten moves" more="ranked" />
      <ol className="hq-moves">
        {moves.map((m) => (
          <li key={m.n} className="hq-card hq-move" data-move={m.n} data-status={m.status ?? "none"}>
            <details>
              <summary className="hq-move-sum">
                <span className="hq-step-n" aria-hidden>
                  {m.n}
                </span>
                <span className="hq-move-name">
                  <b>{m.title}</b>
                  <small>{[m.dept, m.who].filter(Boolean).join(" · ")}</small>
                </span>
                <span className="hq-move-status" data-underway={m.status === "doing" ? "" : undefined}>
                  {m.statusLabel}
                </span>
              </summary>
              <div className="hq-step-more">
                {m.progress && <p>{m.progress}</p>}
                {m.result && <p>{m.result}</p>}
                {m.plan && <p>{m.plan}</p>}
                <p>
                  Measure: {m.measure}. Effort: {m.effort}.
                </p>
              </div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function StoreCard({ store, recorded }: { store: StoreRecord; recorded: boolean }) {
  return (
    <section aria-labelledby="store-title" data-testid="store">
      <SectionHead id="store-title" title="The store" more={recorded ? "App Store lead" : "From the store notes"} />
      <ul className="hq-card hq-store">
        {STORE_ITEMS.map((k) => {
          const e = store[k];
          return (
            <li key={k} data-item={k} data-state={e.state}>
              <details>
                <summary className="hq-store-sum">
                  <span className="hq-store-name">{STORE_LABEL[k]}</span>
                  <span className="hq-move-status" data-underway={e.state === "in_progress" || e.state === "done" ? "" : undefined}>
                    {STORE_STATE_LABEL[e.state]}
                  </span>
                </summary>
                <div className="hq-step-more">
                  {e.value && <p>{e.value}</p>}
                  {e.note && <p>{e.note}</p>}
                  {!e.value && !e.note && <p>Nothing recorded yet.</p>}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AiCheckCard({ check }: { check: GrowthAiCheck }) {
  return (
    <section aria-labelledby="ai-title" data-testid="ai-check">
      <SectionHead id="ai-title" title="What AI tools say about us" more="monthly" />
      <div className="hq-card">
        {!check.ran ? (
          <>
            <p className="hq-h2">No check run yet</p>
            <p className="hq-small">The first one is due {check.due}.</p>
          </>
        ) : (
          <>
            <p className="hq-h2">Last check, {check.check.ranOn}</p>
            <ul className="hq-ai-tools">
              {check.check.tools.map((t) => (
                <li key={t.tool}>
                  <b>{AI_TOOL_LABEL[t.tool]}</b>
                  <span>
                    named in {t.named} of {check.check.prompts}
                    {t.correct != null ? `, described right in ${t.correct}` : ""}
                  </span>
                </li>
              ))}
            </ul>
            {check.check.note && <p className="hq-small">{check.check.note}</p>}
            {check.check.file && <p className="hq-small">Notes: {check.check.file}</p>}
            <p className="hq-small">The next one is due {check.nextDue}.</p>
          </>
        )}
      </div>
    </section>
  );
}

export function SkillsCard() {
  return (
    <section aria-labelledby="skills-title" data-testid="skills">
      <SectionHead id="skills-title" title="The four skills" />
      <ul className="hq-card hq-skills">
        {SKILLS.map((s) => (
          <li key={s.name}>
            <b>{s.name}</b>
            <span>
              {s.for} <em>{s.who}.</em>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
