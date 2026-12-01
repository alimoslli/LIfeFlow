"use client";
import { useEffect, useState } from "react";
import { Share } from "lucide-react";
import { homeScreenLater, iphoneSafariCanInstall, rememberHomeScreenLater } from "@/lib/install-hint";
import { standalone } from "@/lib/push-client";

/**
 * One calm line on the waitlist, after the birthday: the two steps that put LifeFlow's icon on an iPhone's Home Screen
 * before they're let in (owner, 2026-12-01). Only in Safari, not installed; "Later" is remembered on the device.
 */
export function HomeScreenAsk({ className }: { className: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      if (iphoneSafariCanInstall(navigator.userAgent, standalone()) && !homeScreenLater()) setShow(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <section className={className} aria-labelledby="wl-home" data-testid="home-screen-ask">
      <h2 id="wl-home" className="font-display text-[1.5rem] leading-[1.1] font-medium tracking-[-0.03em]">
        Put LifeFlow on your Home Screen
      </h2>
      <p className="mt-2 text-[0.9375rem] leading-relaxed text-white/80">
        Tap Share <Share className="inline h-4 w-4 align-[-2px]" aria-label="Share" />, then Add to Home Screen. The icon will be waiting when your sky is
        ready.
      </p>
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
    </section>
  );
}
