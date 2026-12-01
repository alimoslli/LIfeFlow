"use client";
import { useEffect, useState } from "react";
import { Loader2, Share } from "lucide-react";
import { addPasskey, biometricName, deviceHasBiometrics, PasskeyCancelled, passkeysSupported } from "@/components/auth/passkey-client";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { homeScreenLater, iphoneSafariCanInstall, rememberHomeScreenLater } from "@/lib/install-hint";
import { standalone } from "@/lib/push-client";

type Step = "face" | "saved" | "skipped" | "steps";

/**
 * One calm card on the waitlist, after the birthday, for an iPhone in Safari that hasn't installed LifeFlow yet (owner, 2026-12-01).
 * An installed web app on iPhone has its own storage, so the icon opens signed out: first (when the account has no passkey yet)
 * "Save Face ID for one-tap sign-in" through the same passkey registration as Settings, then the two Home Screen steps.
 * Skipping, or a failure, still shows the steps with one plain line that they'll sign in again in the icon.
 * "Later" is remembered on the device.
 */
export function HomeScreenAsk({ className, hasPasskey }: { className: string; hasPasskey: boolean }) {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState<Step>("steps");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      if (!iphoneSafariCanInstall(navigator.userAgent, standalone()) || homeScreenLater()) return;
      const canFace = !hasPasskey && passkeysSupported() && (await deviceHasBiometrics().catch(() => false));
      if (!live) return;
      setStep(canFace ? "face" : "steps");
      setShow(true);
    })();
    return () => {
      live = false;
    };
  }, [hasPasskey]);
  if (!show) return null;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addPasskey();
      setStep("saved");
    } catch (e) {
      if (!(e instanceof PasskeyCancelled)) setError(e instanceof Error ? e.message : "Couldn't save it.");
      setStep("skipped");
    } finally {
      setBusy(false);
    }
  };

  const bio = biometricName();
  return (
    <section className={className} aria-labelledby="wl-home" data-testid="home-screen-ask" data-step={step}>
      <h2 id="wl-home" className="font-display text-[1.5rem] leading-[1.1] font-medium tracking-[-0.03em]">
        {step === "face" ? `Save ${bio} for one-tap sign-in` : "Put LifeFlow on your Home Screen"}
      </h2>
      {step === "face" ? (
        <>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-white/80">
            The Home Screen icon opens its own space, so it starts signed out. Save {bio} now and the icon signs you in with one tap.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={save} disabled={busy} className="lf-sb lf-sb-sun min-h-11 disabled:opacity-60" data-testid="save-face-id">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PixelIcon name="lock" className="h-4 w-4" />} Save {bio}
            </button>
            <button type="button" onClick={() => setStep("skipped")} disabled={busy} className="lf-sb lf-sb-glass lf-sb-sm min-h-11">
              Skip
            </button>
          </div>
        </>
      ) : (
        <>
          {step === "saved" && (
            <p role="status" className="mt-2 flex items-center gap-2 text-[0.9375rem] text-star-gold" data-testid="face-saved">
              <PixelIcon name="check" className="h-4 w-4" /> {bio} is saved. The icon will sign you in with one tap.
            </p>
          )}
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-white/80">
            Tap Share <Share className="inline h-4 w-4 align-[-2px]" aria-label="Share" />, then Add to Home Screen. The icon will be waiting when your sky is
            ready.
          </p>
          {step === "skipped" && (
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-white/70" data-testid="face-skipped">
              {error ? `${error} ` : ""}You&apos;ll sign in again the first time you open the icon.
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              rememberHomeScreenLater();
              setShow(false);
            }}
            className="lf-sb lf-sb-glass lf-sb-sm mt-4 min-h-11"
          >
            Later
          </button>
        </>
      )}
    </section>
  );
}
