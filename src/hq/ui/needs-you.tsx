"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { NeedsYou } from "@/server/services/hq-room-feed";
import { OpenChat } from "./chat-open";
import { iconOf, titleOf } from "./people";

/**
 * The one card that needs him, inline at the top of HQ's one screen, answered in his words (VOICE.md): "Go for it", "Not yet", "Change
 * something" (which asks what to change, since the team needs to know). The answer is recorded through the decision-card
 * service; HQ never carries it out. The three answers sit on one line (ONE-SCREEN.md polish).
 */
export function NeedsYouCard({
  card,
  action,
  answers,
  chatUrl,
}: {
  card: NeedsYou;
  action: (fd: FormData) => Promise<void>;
  answers: { yes: string; no: string; change: string };
  /** The chat of the head that asked, when HQ knows one: where he can answer in Claude. */
  chatUrl?: string | null;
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
      <form action={action} className="mt-3 grid gap-3">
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
          <div className="hq-answers">
            <Answer value="yes" className="hq-btn-main">
              {answers.yes}
            </Answer>
            <Answer value="no" className="hq-btn-ghost">
              {answers.no}
            </Answer>
            <button type="button" className="hq-btn-ghost" onClick={() => setChanging(true)}>
              {answers.change}
            </button>
          </div>
        )}
      </form>
      {chatUrl && !changing && (
        <div className="hq-ask-chat">
          <OpenChat url={chatUrl} label={`Open ${titleOf(card.from)}'s chat`} testId="ask-open-chat" />
        </div>
      )}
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
