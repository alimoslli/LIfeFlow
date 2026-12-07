"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { PasskeyCancelled, addPasskeyForHq, passkeysSupported } from "@/components/auth/passkey-client";

export function AddHqPasskey() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // false on the server and during hydration, the real answer after: the first paint matches the server
  const unsupported = useSyncExternalStore(
    () => () => {},
    () => !passkeysSupported(),
    () => false,
  );
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await addPasskeyForHq();
      setDone(true);
    } catch (e) {
      if (!(e instanceof PasskeyCancelled)) setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    }
    setBusy(false);
  };
  return (
    <div className="flex w-full flex-col gap-3">
      {!done && (
        <button
          type="button"
          onClick={go}
          disabled={busy || unsupported}
          className="min-h-12 rounded-full bg-[linear-gradient(var(--hq-talk-a),var(--hq-talk-b))] px-6 text-base font-semibold text-[var(--hq-ink)] disabled:opacity-60"
        >
          Add a passkey for Headquarters
        </button>
      )}
      {done && <p role="status">Saved. Next time, Face ID signs you in here.</p>}
      {error && (
        <p role="alert" className="text-sm text-[var(--hq-badge)]">
          {error}
        </p>
      )}
      <Link href="/" prefetch={false} className="min-h-11 py-2 text-sm underline opacity-90">
        {done ? "Open Headquarters" : "Skip for now"}
      </Link>
    </div>
  );
}
