"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { Sheet } from "@/components/ui/sheet";
import { useShell } from "@/components/shell/app-shell";
import { celebrate } from "@/components/motion/burst";
import { cheerSkylings } from "@/components/skylings/night";
import { todayIn } from "@/lib/dates";
import type { Point } from "@/lib/screen";
import type { Proposal } from "@/lib/screen-pin";
import { circledJpeg, fromFile, shareOneFrame } from "./capture";
import { Lasso } from "./lasso";
import { PinCard } from "./pin-card";

/**
 * "Look at my screen" for a laptop browser, and "Attach a screenshot" on a phone (sees-your-screen, owner 2026-12-02). A browser can't look
 * on its own: the person picks the screen, window or tab in the browser's own picker, every time, and one frame is taken and the share
 * stopped at once. A phone can't share its screen at all, so the same moment runs on a screenshot or photo they attach. Then they ask about
 * it (the chat, coach mode, with the picture sent once and never stored) or circle a part with the cloud lasso and put what is on it on their sky.
 * The picture lives only in this component's memory and is dropped when the answer is in, or the sheet is closed.
 */
type Phase = "intro" | "picked" | "asking" | "answered" | "reading" | "card" | "plain";

export function ScreenLookButton({ disabled, className }: { disabled?: boolean; className?: string }) {
  const { assistantName, tz, aiConsent } = useShell();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("intro");
  const [image, setImage] = useState<string | null>(null);
  const [circling, setCircling] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [note, setNote] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState(false);
  const picture = useRef<HTMLImageElement>(null);
  const file = useRef<HTMLInputElement>(null);
  // a browser that can share a screen (a laptop's) is told after hydration; the page the server drew assumes it can't (a phone's)
  const canShare = useSyncExternalStore(
    () => () => {},
    () => typeof navigator.mediaDevices?.getDisplayMedia === "function",
    () => false,
  );

  const reset = () => {
    setPhase("intro");
    setImage(null);
    setCircling(false);
    setQuestion("");
    setAnswer("");
    setNote("");
    setProposal(null);
    setBusy(false);
  };
  const close = () => {
    setOpen(false);
    // the picture goes with the sheet
    reset();
  };
  const fail = (words: string) => {
    setNote(words);
    setPhase("plain");
    setImage(null);
  };

  async function pick(getter: () => Promise<string>) {
    setBusy(true);
    setNote("");
    try {
      setImage(await getter());
      setPhase("picked");
    } catch (e) {
      // closing the browser's picker is not an error
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "AbortError");
      setNote(denied ? "Nothing was shared, so nothing was looked at." : "I couldn't get a picture. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function ask() {
    if (!image) return;
    const shot = image;
    setPhase("asking");
    setAnswer("");
    try {
      const res = await fetch("/api/jarvis/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: question.trim(), module: "home", screen: { image: shot }, clientMessageId: crypto.randomUUID() }),
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        return fail(data.error ?? "I couldn't look just now. Try again in a moment.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let words = "";
      let error = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          try {
            const ev = JSON.parse(line) as { type: string; delta?: string; message?: string };
            if (ev.type === "text" && ev.delta) setAnswer((words += ev.delta));
            else if (ev.type === "error") error = ev.message ?? "";
          } catch {
            /* a partial line is finished by the next chunk */
          }
        }
      }
      if (!words && error) return fail(error);
      // answered: the picture is dropped
      setImage(null);
      setPhase("answered");
    } catch {
      fail("I couldn't look just now. Try again in a moment.");
    }
  }

  async function read(points: Point[]) {
    const img = picture.current;
    if (!img) return;
    setCircling(false);
    const shot = circledJpeg(img, points, img.naturalWidth / img.clientWidth);
    if (!shot) return setNote("Circle a bigger part.");
    setPhase("reading");
    try {
      const res = await fetch("/api/jarvis/screen/read", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image: shot }),
      });
      const data = (await res.json().catch(() => ({}))) as { proposal?: Proposal; error?: string };
      const found = data.proposal && (data.proposal.classes.length || data.proposal.jobs.length || (data.proposal.deadlines?.length ?? 0));
      setImage(null);
      if (res.ok && found) {
        setProposal(data.proposal!);
        setPhase("card");
      } else fail(res.ok ? "I couldn't read that. Try circling a smaller part." : (data.error ?? "I couldn't read that. Try again."));
    } catch {
      fail("I couldn't read that. Try again in a moment.");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          reset();
          setOpen(true);
        }}
        disabled={disabled || !aiConsent}
        aria-label={canShare ? "Look at my screen" : "Show a screenshot"}
        title={canShare ? "Look at my screen" : "Show a screenshot"}
        data-testid="screen-look-open"
        className={
          className ??
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
        }
      >
        <PixelIcon name="find" className="h-[18px] w-[18px]" />
      </button>
      <Sheet open={open} onClose={close} title={canShare ? "Look at my screen" : "Show a screenshot"}>
        <div className="flex flex-col gap-4 p-5" data-testid="screen-look" data-phase={phase}>
          {(phase === "intro" || (phase === "picked" && !image)) && (
            <>
              <h2 className="font-display text-[1.375rem] leading-tight font-medium">
                {canShare ? `Show ${assistantName} this window?` : `Show ${assistantName} a screenshot?`}
              </h2>
              <p className="text-[0.9375rem] leading-relaxed text-text-2">
                {canShare
                  ? `Your browser will ask which screen or window to share. You pick, every time. ${assistantName} looks once, only for your question, and keeps nothing.`
                  : `Attach a screenshot or a photo, then ask about it or circle a part with your finger. ${assistantName} looks once, only for your question, and keeps nothing.`}
              </p>
              {note && (
                <p className="text-sm text-text-2" role="status" data-testid="screen-note">
                  {note}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {canShare && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void pick(shareOneFrame)}
                    className="lf-sb lf-sb-sun lf-sb-sm"
                    data-testid="screen-choose"
                  >
                    Choose what to show
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                  className={canShare ? "lf-sb lf-sb-app lf-sb-sm" : "lf-sb lf-sb-sun lf-sb-sm"}
                  data-testid="screen-attach"
                >
                  Attach a screenshot
                </button>
                <button type="button" onClick={close} className="lf-sb lf-sb-app lf-sb-sm">
                  Not now
                </button>
              </div>
              <input
                ref={file}
                type="file"
                accept="image/*"
                hidden
                data-testid="screen-file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void pick(() => fromFile(f));
                }}
              />
            </>
          )}
          {image && (phase === "picked" || phase === "asking" || phase === "reading") && (
            <>
              <div className="relative overflow-hidden rounded-xl bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={picture}
                  src={image}
                  alt="What you chose to show"
                  className="block h-auto w-full select-none"
                  draggable={false}
                  data-testid="screen-picture"
                />
                {circling && (
                  <Lasso className="absolute inset-0 z-10" onLoop={(p) => void read(p)} onCancel={() => setCircling(false)} hint="Circle the part to read" />
                )}
              </div>
              {note && <p className="text-sm text-text-2">{note}</p>}
              {phase === "picked" && !circling && (
                <>
                  <input
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    maxLength={500}
                    placeholder={`Ask ${assistantName} about it…`}
                    aria-label={`Ask ${assistantName} about it`}
                    onKeyDown={(e) => e.key === "Enter" && void ask()}
                    className="min-h-11 rounded-[1rem] bg-surface-2 px-4 text-[0.9375rem] outline-none focus:ring-2 focus:ring-accent"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void ask()} className="lf-sb lf-sb-sun lf-sb-sm" data-testid="screen-ask">
                      Ask
                    </button>
                    <button type="button" onClick={() => (setNote(""), setCircling(true))} className="lf-sb lf-sb-app lf-sb-sm" data-testid="screen-circle">
                      Circle a part
                    </button>
                    <button type="button" onClick={close} className="lf-sb lf-sb-app lf-sb-sm">
                      Not now
                    </button>
                  </div>
                </>
              )}
              {circling && <p className="text-sm text-text-2">Draw a loop around what you want read.</p>}
              {phase === "asking" && (
                <p className="text-sm text-text-2" role="status">
                  {assistantName} is looking…
                </p>
              )}
              {phase === "reading" && (
                <p className="text-sm text-text-2" role="status">
                  Reading that…
                </p>
              )}
            </>
          )}
          {(phase === "asking" || phase === "answered") && answer && (
            <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap" data-testid="screen-answer" aria-live="polite">
              {answer}
            </p>
          )}
          {phase === "answered" && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={reset} className="lf-sb lf-sb-sun lf-sb-sm">
                Look again
              </button>
              <button type="button" onClick={close} className="lf-sb lf-sb-app lf-sb-sm">
                Done
              </button>
            </div>
          )}
          {phase === "card" && proposal && (
            <PinCard
              proposal={proposal}
              today={todayIn(tz)}
              onClose={close}
              cheer={() => {
                cheerSkylings();
                celebrate(null, "small", "On your sky");
              }}
              className="w-full"
            />
          )}
          {phase === "plain" && (
            <>
              <p className="text-[0.9375rem] leading-relaxed" role="status" data-testid="screen-plain">
                {note}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={reset} className="lf-sb lf-sb-sun lf-sb-sm">
                  Try again
                </button>
                <button type="button" onClick={close} className="lf-sb lf-sb-app lf-sb-sm">
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}
