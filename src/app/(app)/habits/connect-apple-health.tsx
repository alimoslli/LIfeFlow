"use client";
import { useEffect, useState } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { toast } from "@/components/ui/toaster";
import { appleHealthState, connectAppleHealth, disconnectAppleHealth, type AppleHealthState } from "@/lib/native-health";

/**
 * Inside the iPhone app only (nothing renders on the web, where the Shortcut in Settings › Integrations still does this): one tap to
 * read Apple Health on this phone. It names what is read and says it is never used for ads or written back.
 */
export function ConnectAppleHealth() {
  const [state, setState] = useState<AppleHealthState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void appleHealthState().then(setState);
  }, []);
  if (!state?.available) return null;

  const connect = async () => {
    setBusy(true);
    const r = await connectAppleHealth();
    setBusy(false);
    if (!r.ok) return toast(r.error, { tone: "danger" });
    setState({ available: true, connected: true });
    toast(
      r.days > 0
        ? "Apple Health is connected."
        : "Apple Health is connected. Nothing came in yet; if you said no to a type, you can allow it in the Health app.",
    );
  };
  const disconnect = async () => {
    setBusy(true);
    await disconnectAppleHealth();
    setBusy(false);
    setState({ available: true, connected: false });
    toast("Apple Health is disconnected. What was already sent stays on your Health page until you delete it.");
  };

  return (
    <section
      aria-label="Apple Health"
      className="flex items-start gap-3 rounded-[1.25rem] bg-surface p-4 shadow-soft ring-1 ring-border/60"
      data-testid="apple-health-connect"
    >
      <PixelIcon name="health" className="mt-0.5 h-8 w-8 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] font-semibold">{state.connected ? "Apple Health is connected" : "Connect Apple Health"}</p>
        <p className="mt-0.5 text-sm text-text-2">
          {state.connected
            ? "Your steps, sleep and the rest fill in when you open Skylings. Nothing is written back to Health."
            : "Skylings reads your steps, sleep, active energy, exercise, distance, resting heart rate, weight and mindful minutes. You choose which in the next step. Read only if you connect it. When your skyling needs your health numbers to help you, it looks them up and sends them to the AI service that powers it, only to write that answer. They are never used for advertising, never sold, and never used to train any model. Not stored in iCloud, and you can disconnect any time."}
        </p>
        <div className="mt-3">
          {state.connected ? (
            <button type="button" onClick={disconnect} disabled={busy} className="lf-sb lf-sb-app lf-sb-sm">
              Disconnect
            </button>
          ) : (
            <button type="button" onClick={connect} disabled={busy} className="lf-sb lf-sb-sun lf-sb-sm">
              Connect Apple Health
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
