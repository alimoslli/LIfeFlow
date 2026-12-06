"use client";

import { useEffect } from "react";

export function AppReturn({ url }: { url: string }) {
  useEffect(() => {
    window.location.href = url;
  }, [url]);
  return (
    <>
      <h1 className="font-display text-[1.5rem] font-medium">Signed in</h1>
      <p className="text-sm text-text-2">Taking you back to LifeFlow.</p>
      <a href={url} className="lf-sb lf-sb-sun flex min-h-12 items-center justify-center px-6">
        Open LifeFlow
      </a>
    </>
  );
}
