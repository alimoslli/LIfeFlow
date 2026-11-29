"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { NeedsYou } from "@/server/services/hq-room-feed";
import { iconOf, titleOf } from "./people";

/**
 * The one card that needs him, inline on Home, answered in his words (VOICE.md): "Go for it", "Not yet", "Change
 * something" (which asks what to change, since the team needs to know). The answer is recorded through the decision-card
 * service; HQ never carries it out.
 */
export function NeedsYouCard({
  card,
  action,
  answers,
}: {
  card: NeedsYou;
  action: (fd: FormData) => Promise<void>;
  answers: { yes: string; no: string; change: string };
}) {
  const [changing, setChanging] = useState(false);
  return (
    <section id="needs-you" className="hq-card hq-ask" aria-labelledby="ask-title" data-testid="needs-you">
      <p className="hq-small flex items-center gap-1.5 font-medium">
        <PixelIcon name={iconOf(card.from)} className="h-4 w-4" />
        {titleOf(card.from)}
      </p>
      <h2 id="ask-title" className="hq-ask-title">
        {card.ask}
      </h2>
      {card.why && <p className="hq-body mt-1">{card.why}</p>}
      <form action={action} className="mt-4 grid gap-3">
        <input type="hidden" name="id" value={card.id} />
        {changing ? (
          <>
            <label className="grid gap-1.5">
              <span className="hq-small font-medium">What should change?</span>
              <textarea name="note" required maxLength={1000} rows={3} className="hq-input" autoFocus />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="hq-btn-ghost" onClick={() => setChanging(false)}>
                Never mind
              </button>
              <Answer value="change" className="hq-btn-main">
                Send it back
              </Answer>
            </div>
          </>
        ) : (
          <>
            <Answer value="yes" className="hq-btn-main">
              <PixelIcon name="check" className="h-4 w-4" />
              {answers.yes}
            </Answer>
            <div className="grid grid-cols-2 gap-3">
              <Answer value="no" className="hq-btn-ghost">
                {answers.no}
              </Answer>
              <button type="button" className="hq-btn-ghost" onClick={() => setChanging(true)}>
                {answers.change}
              </button>
            </div>
          </>
        )}
      </form>
    </section>
  );
}

/** One answer: sent once (every answer waits while one is on its way), so a double tap never answers twice. */
function Answer({ value, className, children }: { value: string; className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button name="answer" value={value} className={className} disabled={pending} aria-disabled={pending}>
      {children}
    </button>
  );
}
