"use client";
import { useState, useSyncExternalStore } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { inAppBrowser, openOutsideHref } from "@/lib/install-hint";

/**
 * One calm step, on the waitlist page only, for someone who joined inside Instagram, TikTok or another app's own browser
 * (owner, 2026-12-01: the first look stays smooth inside Instagram; the step comes after they join, with one tap to Safari). The
 * Instagram bridge): those can't put LifeFlow on the Home Screen, so we say how to open it in Safari (Chrome on Android),
 * with "Copy link" as the way that always works. The link keeps the address's query, so an invite code (/?invite=...) comes along.
 * Nothing shows in a real browser, and no Home Screen steps show inside an app's browser.
 */
export function OpenInBrowser({ className, tone = "night" }: { className?: string; tone?: "night" | "app" }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  // the server and the first paint say "not in an app" (no user agent), then the browser's own answer
  const ua = useSyncExternalStore(
    () => () => {},
    () => navigator.userAgent,
    () => "",
  );
  const found = inAppBrowser(ua);
  // The page's own address for the one-tap jump (the first paint has none; the card only shows in the browser anyway).
  const here = useSyncExternalStore(
    () => () => {},
    () => location.href,
    () => "",
  );
  if (!found) return null;
  const jump = here ? openOutsideHref(found.os, here) : null;

  const copy = async () => {
    const link = `${location.origin}${location.pathname}${location.search}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
    } catch {
      try {
        const box = document.createElement("textarea");
        box.value = link;
        box.setAttribute("readonly", "");
        box.style.position = "fixed";
        box.style.opacity = "0";
        document.body.appendChild(box);
        box.select();
        const ok = document.execCommand("copy");
        box.remove();
        setCopied(ok ? "yes" : "no");
      } catch {
        setCopied("no");
      }
    }
  };

  const night = tone === "night";
  const quiet = night ? "text-white/80" : "text-muted";
  return (
    <section
      className={className ?? `rounded-[1.5rem] p-5 ${night ? "bg-white/[0.08] text-white ring-1 ring-white/20 backdrop-blur-md" : "bg-accent-soft text-text"}`}
      aria-labelledby="lf-ext-title"
      data-testid="open-in-browser"
      data-app={found.app}
    >
      <h2 id="lf-ext-title" className="font-display text-[1.25rem] leading-[1.2] font-medium tracking-[-0.02em]">
        Open Skylings in {found.browser} to keep it on your Home Screen
      </h2>
      {jump && (
        <a href={jump} className="lf-sb lf-sb-sun mt-4 flex min-h-12 w-full items-center justify-center gap-2 text-[1.0625rem]" data-testid="open-outside">
          Open in {found.browser} <PixelIcon name="arrow" className="h-4 w-4" />
        </a>
      )}
      <p className={`mt-3 text-[0.9375rem] leading-relaxed ${quiet}`}>
        {jump ? `If nothing happens, ${found.app} opens links in its own window. To leave it:` : `${found.app} opens links in its own window. To leave it:`}
      </p>
      <ol className={`mt-2 list-decimal space-y-1 pl-5 text-[0.9375rem] leading-relaxed ${night ? "text-white/90" : "text-text"}`}>
        {found.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p className={`mt-2 text-[0.9375rem] leading-relaxed ${quiet}`}>Or copy the link and paste it into {found.browser}.</p>
      <button type="button" onClick={copy} className="lf-sb lf-sb-sun mt-4 min-h-11" data-testid="copy-link">
        <PixelIcon name={copied === "yes" ? "check" : "copy"} className="h-4 w-4" /> {copied === "yes" ? "Link copied" : "Copy link"}
      </button>
      <p role="status" className={`mt-2 text-[0.9375rem] ${quiet}`} data-testid="copy-status">
        {copied === "yes"
          ? `Now open ${found.browser} and paste it in the address bar.`
          : copied === "no"
            ? "Couldn't copy it. Press and hold the address to copy it."
            : ""}
      </p>
    </section>
  );
}
