"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Keeps a window current: it asks the server for a fresh render when it is focused and every minute (the skyling "changes with the sky"). */
export function useMoments() {
  const router = useRouter();
  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), 60_000);
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [router]);
}
