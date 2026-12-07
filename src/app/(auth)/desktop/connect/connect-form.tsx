"use client";
import { useState, useTransition } from "react";
import { SkyButton } from "@/components/skylings/sky-button";
import { connectDesktopAction } from "./actions";

export function ConnectForm({ challenge, state }: { challenge: string; state: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  function connect() {
    setError(null);
    start(async () => {
      const r = await connectDesktopAction(challenge, state);
      if (r.href) {
        setSent(true);
        window.location.href = r.href;
      } else setError(r.error ?? "That didn't work.");
    });
  }
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-[2.375rem] leading-[1.1] font-medium tracking-tight">Connect your Mac.</h1>
        <p className="mt-2 text-[0.9375rem] text-muted">
          Your skyling will live on your screen, with your day beside it. Only connect if you just chose Connect in Skylings on your Mac.
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-2.5 text-sm text-danger">
          {error}
        </p>
      )}
      {sent ? (
        <p role="status" className="rounded-2xl bg-accent-soft px-4 py-3 text-sm text-text">
          Done. You can close this tab and go back to Skylings on your Mac.
        </p>
      ) : (
        <SkyButton type="button" onClick={connect} disabled={pending} className="w-full">
          {pending ? "Connecting…" : "Connect"}
        </SkyButton>
      )}
    </div>
  );
}
