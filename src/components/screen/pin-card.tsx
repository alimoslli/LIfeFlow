"use client";
import { useState } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { savePinAction, undoPinAction } from "@/app/(app)/_screen/actions";
import { hm12, keptFromRows, pinHeadline, rowOk, rowsFromProposal, rowWords, type PinRow, type Proposal } from "@/lib/screen-pin";
import { cn } from "@/lib/utils";

/**
 * "4 shifts this week. Put them on your sky?" (sees-your-screen, owner 2026-12-02): one card, one row per thing read off the circled part of the
 * screen. A row can be dropped (the pixel tick) or fixed (its words and times become fields); only the kept rows are saved, through the same
 * services a told schedule uses, with Undo that takes back exactly what this card added. Never saves without the yes. The words and the buttons
 * are the app's own; nothing here says "AI" or names a model.
 */
export function PinCard({
  proposal,
  today,
  onClose,
  onSaved,
  cheer,
  onLanded,
  className,
  testid = "pin-card",
}: {
  proposal: Proposal;
  today: string;
  onClose: () => void;
  /** Something was added or taken back: the page around it shows it (a refresh, or a nudge to the other windows). */
  onSaved?: (what: "saved" | "undone") => void;
  /** A star for what was added. Omitted: nothing plays here (the Mac app plays it next to the skyling instead). */
  cheer?: () => void;
  /**
   * The add sheet's way: when the save lands, the card closes and this says what was added (`message`) with an `undo` that takes back exactly
   * that, so the skyling can say it in its own words with a real Undo (owner, 2026-12-06). Omitted: the card shows its own landed step.
   */
  onLanded?: (message: string, undo: () => Promise<boolean>) => void;
  className?: string;
  testid?: string;
}) {
  const [rows, setRows] = useState<PinRow[]>(() => rowsFromProposal(proposal));
  const [fixing, setFixing] = useState<string | null>(null);
  const [phase, setPhase] = useState<"ask" | "saving" | "saved" | "undone">("ask");
  const [message, setMessage] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const patch = (id: string, p: Partial<PinRow>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const kept = rows.filter((r) => r.keep);
  const ready = kept.length > 0 && kept.every(rowOk);

  async function save() {
    setError("");
    setPhase("saving");
    const r = await savePinAction(keptFromRows(rows)).catch(() => null);
    if (!r?.ok) {
      setPhase("ask");
      return setError(r?.error ?? "That didn't save. Try again.");
    }
    cheer?.();
    if (onLanded) {
      const token = r.undo ?? null;
      onLanded(r.message ?? "Added.", async () => {
        const u = token ? await undoPinAction(token).catch(() => null) : null;
        onSaved?.("undone");
        return !!u?.ok;
      });
      onSaved?.("saved");
      return onClose();
    }
    setMessage(r.message ?? "Added.");
    setToken(r.undo ?? null);
    setPhase("saved");
    onSaved?.("saved");
  }
  async function undo() {
    if (!token) return;
    const r = await undoPinAction(token).catch(() => null);
    if (!r?.ok) return setError(r?.error ?? "Couldn't take that back.");
    setToken(null);
    setMessage("Took that back.");
    setPhase("undone");
    onSaved?.("undone");
  }

  return (
    <div
      className={cn(
        "flex max-h-[min(70vh,34rem)] w-[21rem] max-w-full flex-col gap-3 overflow-y-auto rounded-[1.5rem] bg-surface p-4 shadow-lift ring-1 ring-border/70",
        className,
      )}
      data-testid={testid}
      role="dialog"
      aria-label="Put these on your sky"
    >
      {phase === "saved" || phase === "undone" ? (
        <>
          <p className="text-[0.9375rem] font-medium" data-testid="pin-done" aria-live="polite">
            {message}
          </p>
          <div className="flex flex-wrap gap-2">
            {phase === "saved" && token && (
              <button type="button" onClick={() => void undo()} className="lf-sb lf-sb-app lf-sb-sm" data-testid="pin-undo">
                <PixelIcon name="undo" className="h-4 w-4" /> Undo
              </button>
            )}
            <button type="button" onClick={onClose} className="lf-sb lf-sb-app lf-sb-sm">
              Done
            </button>
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
        </>
      ) : (
        <>
          <p className="font-display text-[1.125rem] leading-snug font-medium" data-testid="pin-headline">
            {pinHeadline(rows, today)}
          </p>
          <ul className="flex flex-col gap-1.5" data-testid="pin-rows">
            {rows.map((r) => {
              const w = rowWords(r);
              const open = fixing === r.id;
              return (
                <li
                  key={r.id}
                  className={cn("rounded-xl bg-surface-2 px-2.5 py-2", !r.keep && "opacity-55")}
                  data-testid="pin-row"
                  data-already={r.already ? "true" : undefined}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => patch(r.id, { keep: !r.keep })}
                      disabled={!!r.already}
                      aria-label={r.keep ? `Leave out ${w.title}` : `Keep ${w.title}`}
                      aria-pressed={r.keep}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    >
                      <PixelIcon name={r.keep ? "todo" : "box"} className="h-4 w-4" />
                    </button>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem]">{w.title}</span>
                      <span className="block truncate text-xs text-muted">{w.detail}</span>
                    </span>
                    {r.keep && !r.already && (
                      <button
                        type="button"
                        onClick={() => setFixing(open ? null : r.id)}
                        aria-label={`Fix ${w.title}`}
                        aria-expanded={open}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted"
                      >
                        <PixelIcon name="edit" className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {open && r.keep && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm" data-testid="pin-fix">
                      <input
                        value={r.name}
                        onChange={(e) => patch(r.id, { name: e.target.value, ...(r.job !== undefined && { job: e.target.value }) })}
                        aria-label="Name"
                        maxLength={200}
                        className="min-w-0 flex-1 basis-full rounded-lg bg-surface px-2 py-1.5 outline-none focus:ring-2 focus:ring-accent"
                      />
                      {r.kind === "shift" || r.kind === "due" ? (
                        <input
                          type="date"
                          value={r.date ?? ""}
                          onChange={(e) => patch(r.id, { date: e.target.value })}
                          aria-label="Day"
                          className="rounded-lg bg-surface px-2 py-1.5 outline-none focus:ring-2 focus:ring-accent"
                        />
                      ) : null}
                      <input
                        type="time"
                        value={r.start ?? ""}
                        onChange={(e) => patch(r.id, { start: e.target.value })}
                        aria-label={r.kind === "due" ? "Due at" : "Starts"}
                        className="rounded-lg bg-surface px-2 py-1.5 outline-none focus:ring-2 focus:ring-accent"
                      />
                      {r.kind !== "due" && (
                        <input
                          type="time"
                          value={r.end ?? ""}
                          onChange={(e) => patch(r.id, { end: e.target.value })}
                          aria-label="Ends"
                          className="rounded-lg bg-surface px-2 py-1.5 outline-none focus:ring-2 focus:ring-accent"
                        />
                      )}
                      {r.kind === "due" && !r.start && <span className="text-xs text-muted">No time shown: saved for the whole day.</span>}
                      {!rowOk(r) && <span className="text-xs text-danger">{r.start && !hm12(r.start) ? "Check the time." : "Add what is missing."}</span>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {error && (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void save()}
              disabled={!ready || phase === "saving"}
              className="lf-sb lf-sb-sun lf-sb-sm"
              data-testid="pin-save"
            >
              Put {kept.length === 1 ? "it" : "them"} on my sky
            </button>
            <button type="button" onClick={onClose} className="lf-sb lf-sb-app lf-sb-sm" data-testid="pin-not-now">
              Not now
            </button>
          </div>
        </>
      )}
    </div>
  );
}
