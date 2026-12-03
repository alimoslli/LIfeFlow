"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PinCard } from "@/components/screen/pin-card";
import { Lasso } from "@/components/screen/lasso";
import { placeCard, type Point, type Rect } from "@/lib/screen";
import type { Proposal } from "@/lib/screen-pin";
import { desktop, type LookStage } from "./bridge";

/**
 * The overlay of one look (LifeFlow for Mac, owner's yes, 2026-12-02), drawn over the whole display and click-through everywhere except what
 * is being used: a thin edge glow, one small note, the lasso while a loop is drawn, and ONE card beside the circled area (never over it). It
 * exists only while a look is open (desktop/src/look.cjs), shows one note or one card at a time (the newer one replaces the older), and runs
 * nothing of its own: no timer except the card's own "goes away if untouched", no animation loop (the glow and the note fade in once).
 */
const CARD_WIDTH = 336;
const IDLE_MS = 45_000;
const SUN = "#f5b83d";

export function LookOverlay({ today }: { today: string }) {
  const [stage, setStage] = useState<LookStage>("none");
  const [bounds, setBounds] = useState<Rect>({ x: 0, y: 0, width: 0, height: 0 });
  const [skyling, setSkyling] = useState<Rect | null>(null);
  const [loop, setLoop] = useState<Point[] | null>(null);
  const [area, setArea] = useState<Rect | null>(null);
  const [card, setCard] = useState<{ proposal?: Proposal; note?: string } | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const cardEl = useRef<HTMLDivElement>(null);
  // where the skyling points (the overlay's own pixels): one ring and at most four words, never over the spot; a new point replaces the old
  const [point, setPoint] = useState<{ x: number; y: number; label?: string; skyling?: Rect } | null>(null);
  const [labelAt, setLabelAt] = useState<{ x: number; y: number } | null>(null);
  const labelEl = useRef<HTMLDivElement>(null);
  const idle = useRef(0);
  const circling = useRef(false);

  const clear = useCallback(() => {
    setLoop(null);
    setArea(null);
    setCard(null);
    setPos(null);
  }, []);

  useEffect(() => {
    const d = desktop();
    void d?.lookInit().then((i) => {
      if (!i) return;
      setBounds({ x: 0, y: 0, width: i.width, height: i.height });
      setSkyling(i.skyling);
      setStage(i.stage);
    });
    const stopStage = d?.onLookStage((s) => {
      circling.current = s.stage === "circling";
      // a new note or a new circle replaces what was there: one thing at a time
      if (s.stage === "note" || s.stage === "circling") clear();
      if (s.stage === "none") setPoint(null);
      setStage(s.stage);
    });
    const stopPoint = d?.onPoint((p) => {
      setLabelAt(null);
      setPoint(p ? { x: p.x, y: p.y, label: p.label, skyling: p.skyling } : null);
    });
    return () => {
      stopStage?.();
      stopPoint?.();
    };
  }, [clear]);

  // the window takes the mouse only over the note and the card (the shell opens all of it while a loop is drawn)
  const hot = {
    onPointerEnter: () => desktop()?.setInteractive(true),
    onPointerLeave: () => !circling.current && desktop()?.setInteractive(false),
  };

  const closeCard = useCallback(() => {
    window.clearTimeout(idle.current);
    clear();
    desktop()?.lookCardClosed();
  }, [clear]);
  // an answer nobody touches goes away by itself
  const arm = useCallback(() => {
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(closeCard, IDLE_MS);
  }, [closeCard]);
  useEffect(() => {
    if (stage === "card" && card) arm();
    return () => window.clearTimeout(idle.current);
  }, [stage, card, arm]);

  async function read(points: Point[]) {
    setLoop(points);
    const d = desktop();
    const part = await d?.lookLasso(points);
    if (!part) return;
    setArea(part.area);
    // the circled part has gone into the call (or started one): the skyling answers about exactly it. The reader runs beside that, and a card
    // is offered only when it really finds dated things (shifts, classes, due dates) in the circled part
    const quiet = () => {
      setLoop(null);
      setArea(null);
      d?.lookCardClosed();
    };
    let next: { proposal?: Proposal; note?: string };
    try {
      const res = await fetch("/api/jarvis/screen/read", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image: part.image }),
      });
      const data = (await res.json().catch(() => ({}))) as { proposal?: Proposal; error?: string };
      const found = data.proposal && (data.proposal.classes.length || data.proposal.jobs.length || (data.proposal.deadlines?.length ?? 0));
      if (!found && part.call) return quiet();
      next =
        res.ok && found
          ? { proposal: data.proposal }
          : { note: res.ok ? "I couldn't read that. Try circling a smaller part." : (data.error ?? "I couldn't read that. Try again.") };
    } catch {
      if (part.call) return quiet();
      next = { note: "I couldn't read that. Try again in a moment." };
    }
    setCard(next);
    d?.lookReadDone();
  }

  // the card sits beside the circled area: measured, then placed clear of it and of the skyling
  useLayoutEffect(() => {
    const el = cardEl.current;
    if (!el || !area || !card) return;
    const size = { width: el.offsetWidth, height: el.offsetHeight };
    // clear of the skyling's corner and of the note the glow window shows at the top
    const note = { x: bounds.width / 2 - 340, y: 28, width: 680, height: 60 };
    const at = placeCard(area, size, bounds, skyling ? [skyling, note] : [note]);
    setPos(at ? { x: at.x, y: at.y } : { x: Math.max(16, bounds.width - size.width - 16), y: 56 });
  }, [area, card, bounds, skyling, stage]);

  // the label sits beside the ring, clear of it, of the skyling's corner and of a card; a card the ring or its words would touch goes (the older one goes)
  useLayoutEffect(() => {
    if (!point) return;
    const ring = { x: point.x - 18, y: point.y - 18, width: 36, height: 36 };
    let rect: Rect = ring;
    if (point.label && labelEl.current) {
      const size = { width: labelEl.current.offsetWidth, height: labelEl.current.offsetHeight };
      const card = cardEl.current?.getBoundingClientRect();
      // clear of the skyling's corner, of where it stands to point (so it never covers the words), and of a card
      const avoid: Rect[] = [
        ...(skyling ? [skyling] : []),
        ...(point.skyling ? [point.skyling] : []),
        ...(card ? [{ x: card.x, y: card.y, width: card.width, height: card.height }] : []),
      ];
      const at = placeCard(ring, size, bounds, avoid, 8);
      if (at) {
        setLabelAt({ x: at.x, y: at.y });
        rect = {
          x: Math.min(ring.x, at.x),
          y: Math.min(ring.y, at.y),
          width: Math.max(ring.x + 36, at.x + at.width) - Math.min(ring.x, at.x),
          height: Math.max(ring.y + 36, at.y + at.height) - Math.min(ring.y, at.y),
        };
      }
    }
    const card = cardEl.current?.getBoundingClientRect();
    if (card && card.x < rect.x + rect.width && rect.x < card.x + card.width && card.y < rect.y + rect.height && rect.y < card.y + card.height) closeCard();
  }, [point, bounds, skyling, closeCard]);

  return (
    <main className="lf-look" data-testid="look-overlay" data-stage={stage}>
      {point && (
        <>
          <div className="lf-look-ring" data-testid="point-ring" style={{ left: point.x - 18, top: point.y - 18 }} aria-hidden />
          {point.label && (
            <div
              ref={labelEl}
              className="lf-look-point-label"
              data-testid="point-label"
              style={{ left: labelAt?.x ?? 0, top: labelAt?.y ?? 0, visibility: labelAt ? "visible" : "hidden" }}
              aria-hidden
            >
              {point.label}
            </div>
          )}
        </>
      )}
      {stage === "circling" && (
        <>
          <Lasso onLoop={(p) => void read(p)} onCancel={() => desktop()?.lookCancel()} hint="Draw a loop around what you want read" />
        </>
      )}
      {loop && (stage === "reading" || stage === "card") && (
        <svg className="lf-look-loop" width={bounds.width} height={bounds.height} aria-hidden data-testid="look-loop">
          <polygon points={loop.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="rgba(24,28,48,0.9)" strokeWidth={7} strokeLinejoin="round" />
          <polygon points={loop.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={SUN} strokeWidth={4} strokeLinejoin="round" />
        </svg>
      )}
      {stage === "card" && card && (
        <div
          ref={cardEl}
          className="lf-look-card"
          data-testid="look-card"
          style={{ left: pos?.x ?? 0, top: pos?.y ?? 0, width: CARD_WIDTH, visibility: pos ? "visible" : "hidden" }}
          onPointerMove={arm}
          onPointerDown={arm}
          {...hot}
        >
          {card.proposal ? (
            <PinCard
              proposal={card.proposal}
              today={today}
              onClose={closeCard}
              cheer={() => desktop()?.lookSaved()}
              onSaved={(what) => what === "undone" && desktop()?.notifyChanged()}
              className="w-full"
            />
          ) : (
            <div className="flex w-full flex-col gap-3 rounded-[1.5rem] bg-surface p-4 shadow-lift ring-1 ring-border/70" data-testid="look-plain">
              <p className="text-[0.9375rem]">{card.note}</p>
              <button type="button" onClick={closeCard} className="lf-sb lf-sb-app lf-sb-sm self-start">
                OK
              </button>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
