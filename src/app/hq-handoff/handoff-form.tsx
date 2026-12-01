"use client";
import { useEffect, useRef } from "react";

/** Posts the one-time token to Headquarters' address by itself (a form post, so it never sits in an address or a log). */
export function HandoffForm({ action, token }: { action: string; token: string }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.submit();
  }, []);
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <form ref={form} method="post" action={action} className="text-center">
        <input type="hidden" name="token" value={token} />
        <p className="mb-4">Opening Headquarters…</p>
        <button type="submit" className="min-h-11 rounded-full border px-5">
          Continue
        </button>
      </form>
    </main>
  );
}
