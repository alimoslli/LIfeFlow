"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiveVoice, type VoicePhase } from "@/components/jarvis/voice-call";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { skylingDoes, skylingMouthSet } from "@/components/skylings/activity";
import { prefersReducedMotion } from "@/components/motion/gsap";
import { UNDOABLE_TOOLS } from "@/components/jarvis/suggestions";
import { undoChatToolsAction } from "@/app/(app)/jarvis/actions";
import { appHref, isAppPath, viewAtName } from "@/lib/app-routes";
import { desktop, shellCanLook } from "./bridge";
import { CallCaption, useCallCaption } from "./call-caption";
import { mouthFrame, poseForPhase, VOICE_SILENCE_MS } from "./voice-poses";

type Saved = { callId: string; name: string; summary: string; viewAt?: string; undone?: boolean };
type Ask = { actionId: string; summary: string; status: "pending" | "working" | "done" | "cancelled" | "failed"; result?: string };

/**
 * Talking with the skyling from LifeFlow for Mac (ADR 0036): the app's own live voice (`LiveVoice`: the same session route,
 * ephemeral client secret, AI gate, limits and consent as the chat), in the skyling's bubble. While it plays its voice the
 * skyling's mouth follows the audio level, while you speak it listens, its words show as captions, and what its tools save
 * lands here with Undo and a way to open it in LifeFlow, as in the chat.
 */
export function DesktopVoice({
  name,
  onEnd,
  onIdle,
  refresh,
  look,
  onCircle,
  onLookNow,
}: {
  name: string;
  onEnd: (error: string | null, look?: number) => void;
  /** The call ended on its own because nobody was talking: say "Call ended. Tap to call again." (nothing paid is spoken). */
  onIdle?: () => void;
  refresh: () => void;
  /** One picture of their screen for this call (⌥ Z): sent into the call once when it opens, then dropped. */
  look?: { image: string; id?: number };
  /** While a look is on: the call bar's own "Circle part of the screen" button. */
  onCircle?: () => void;
  /** The call looked at their screen on request (not at its start): the shell's look number for this call, so the look ends with the call. */
  onLookNow?: (id: number) => void;
}) {
  const captions = useCallCaption();
  const [saved, setSaved] = useState<Saved[]>([]);
  const [asks, setAsks] = useState<Ask[]>([]);
  const conversation = useRef<string | null>(null);
  // which look this call belongs to, fixed when it starts: its end is told with this number, never the current one
  const myLook = useRef(look?.id);
  const reduced = useRef(false);
  const lastMouth = useRef(0);

  useEffect(() => {
    reduced.current = prefersReducedMotion();
    skylingDoes("think");
    return () => {
      skylingMouthSet(0);
      skylingDoes(null);
      // the call is over: the microphone grant ends with it
      desktop()?.releaseMic();
    };
  }, []);

  const onPhase = useCallback((phase: VoicePhase) => {
    const pose = poseForPhase(phase);
    if (pose) skylingDoes(pose);
    if (phase !== "speaking") skylingMouthSet(0);
  }, []);
  const onLevel = useCallback((them: number) => {
    // still frames under reduced motion: at most four changes a second
    const now = performance.now();
    if (reduced.current && now - lastMouth.current < 250) return;
    lastMouth.current = now;
    skylingMouthSet(mouthFrame(them, reduced.current));
  }, []);

  // LifeFlow for Mac, a shell new enough to take a fresh picture on request: the call may look when asked and show where something is
  const lookNowTold = useRef(onLookNow);
  useEffect(() => {
    lookNowTold.current = onLookNow;
  });
  const hands = useMemo(
    () =>
      shellCanLook()
        ? {
            take: async () => {
              const r = await desktop()!.lookNow();
              if (!r.ok) return { error: r.reason };
              lookNowTold.current?.(r.id);
              return { image: r.image };
            },
            point: async (p: { x: number; y: number; label?: string }) => {
              const r = await desktop()!.pointAt({ ...p, reduced: prefersReducedMotion() });
              return { ok: r.ok, error: r.reason };
            },
          }
        : undefined,
    [],
  );
  const undo = async (t: Saved) => {
    if (!conversation.current) return;
    const r = await undoChatToolsAction(conversation.current, [t.callId]).catch(() => null);
    if (r?.ok) {
      setSaved((l) => l.map((x) => (x.callId === t.callId ? { ...x, undone: true } : x)));
      refresh();
    }
  };
  const decide = async (a: Ask, decision: "confirm" | "cancel") => {
    const mark = (p: Partial<Ask>) => setAsks((l) => l.map((x) => (x.actionId === a.actionId ? { ...x, ...p } : x)));
    mark({ status: "working" });
    const res = await fetch(`/api/jarvis/actions/${a.actionId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision }),
    }).catch(() => null);
    const data = ((await res?.json().catch(() => null)) ?? {}) as { status?: string; message?: string };
    if (res?.ok && data.status === "executed") {
      mark({ status: "done", result: data.message ?? "Done." });
      refresh();
    } else mark({ status: data.status === "cancelled" ? "cancelled" : "failed", result: data.message ?? "That didn't go through." });
  };

  return (
    <div className="flex flex-col gap-2" data-testid="desktop-voice">
      <LiveVoice
        module="home"
        assistantName={name}
        conversationId={null}
        silenceEndMs={VOICE_SILENCE_MS}
        look={look}
        desktopLook={hands}
        onPhase={onPhase}
        onLevel={onLevel}
        onCaption={(text, final) => captions.feed({ who: "her", text, final })}
        onSaved={(t) => {
          setSaved((l) => [...l, t]);
          // what a call just saved shows on the sky, and in the day box, at once
          refresh();
        }}
        onConversation={(id) => (conversation.current = id)}
        // a heard line reaches here only once the call has kept it (never a noise burst or filler); her finished line is the last caption event
        onLine={(role, text) => role === "user" && captions.feed({ who: "you", text, final: true })}
        onTool={() => undefined}
        onConfirmation={(actionId, summary) => setAsks((l) => [...l, { actionId, summary, status: "pending" }])}
        onEnd={(error) => onEnd(error, myLook.current)}
        onIdle={onIdle}
      />
      {look && onCircle && (
        <button type="button" onClick={onCircle} className="lf-sb lf-sb-sun lf-sb-sm self-start" data-testid="call-circle">
          Circle part of the screen
        </button>
      )}
      <CallCaption line={captions.line} shown={captions.shown} />
      {saved.map((t) => (
        <div key={t.callId} className="lf-rows flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm" data-testid="desktop-saved">
          <span className="min-w-0 flex-1 break-words">{t.undone ? "Took that back." : t.summary || "Saved."}</span>
          {!t.undone && (UNDOABLE_TOOLS as readonly string[]).includes(t.name) && (
            <button type="button" onClick={() => void undo(t)} className="lf-sb lf-sb-app lf-sb-sm">
              <PixelIcon name="undo" className="h-4 w-4" /> Undo
            </button>
          )}
          {!t.undone && t.viewAt && isAppPath(t.viewAt) && (
            <button type="button" onClick={() => desktop()?.openInBrowser(appHref(t.viewAt!))} className="lf-sb lf-sb-app lf-sb-sm">
              Open {viewAtName(t.viewAt)}
            </button>
          )}
        </div>
      ))}
      {asks.map((a) => (
        <div key={a.actionId} className="flex flex-col gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm" data-testid="desktop-confirm">
          <span>{a.result ?? a.summary}</span>
          {a.status === "pending" && (
            <span className="flex gap-2">
              <button type="button" onClick={() => void decide(a, "confirm")} className="lf-sb lf-sb-sun lf-sb-sm">
                Confirm
              </button>
              <button type="button" onClick={() => void decide(a, "cancel")} className="lf-sb lf-sb-app lf-sb-sm">
                Cancel
              </button>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
