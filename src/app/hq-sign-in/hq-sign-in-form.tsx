"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { PasskeyCancelled, passkeysSupported, signInToHqWithPasskey } from "@/components/auth/passkey-client";

/** The one button on Headquarters' sign-in screen: Face ID (a passkey). The fallback is a plain link to LifeFlow's handoff page. */
export function HqSignInForm({ fallbackHref, failed }: { fallbackHref: string | null; failed: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(failed ? "That didn't work. Try again." : null);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setSupported(passkeysSupported()), 0);
    return () => clearTimeout(t);
  }, []);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInToHqWithPasskey();
      // a full load, so the new session is what the page is drawn from
      window.location.replace("/");
    } catch (e) {
      if (!(e instanceof PasskeyCancelled)) setError(e instanceof Error ? e.message : "That didn't work. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 flex flex-col gap-3">
      <button
        type="button"
        onClick={go}
        disabled={busy || !supported}
        className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-[linear-gradient(var(--hq-talk-a),var(--hq-talk-b))] px-6 text-base font-semibold text-[var(--hq-ink)] disabled:opacity-60"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        Sign in with Face ID
      </button>
      {!supported && <p className="text-center text-sm opacity-80">This browser can&apos;t use Face ID here.</p>}
      {error && (
        <p role="alert" className="text-center text-sm text-[var(--hq-badge)]">
          {error}
        </p>
      )}
      {fallbackHref && (
        <a href={fallbackHref} className="min-h-11 py-2 text-center text-sm underline opacity-90">
          Sign in on Skylings instead
        </a>
      )}
    </div>
  );
}
