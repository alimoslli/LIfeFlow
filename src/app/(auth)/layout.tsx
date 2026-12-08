import Link from "next/link";
import { headers } from "next/headers";
import { isShellAgent } from "@/lib/shell-route";
import { BrandLockup } from "@/components/brand/brand-mark";
import { NightSky } from "@/components/skylings/night-sky";

/**
 * Sign-up, sign-in and password pages (remade 2026-11-09 with the landing): the skylings' night beside the form on a
 * laptop, above it on a phone, where the form rises over the sky like the morning.
 */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  // Inside the iPhone app (owner, 2026-12-07): the night and the form, nothing of the website: no logo link to the front page,
  // no tagline, no laptop panel. Only the Terms and Privacy links stay. The sky is a slim strip here so the sign-in form, its
  // links and the home indicator's room fit one 844 px screen without a scroll (the audit, 2026-12-08: 107 px too tall).
  if (isShellAgent((await headers()).get("user-agent"))) {
    return (
      <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-bg" data-testid="shell-auth">
        <div className="relative isolate h-[clamp(8rem,17svh,20rem)] overflow-hidden bg-night-ground pt-[var(--lf-inset-top)]">
          <div className="absolute inset-x-0 top-0 bottom-8">
            <NightSky stage="strip" />
          </div>
        </div>
        <div className="relative z-10 -mt-8 flex flex-col rounded-t-[2rem] bg-bg px-6 pt-6 pb-[max(0.5rem,var(--lf-inset-bottom))]">
          <div className="flex flex-1 items-center">
            <div className="animate-rise mx-auto w-full max-w-sm py-1">{children}</div>
          </div>
          <p className="py-2 text-center text-xs text-muted">
            <Link href="/privacy" className="inline-flex min-h-11 items-center px-2 hover:text-text">
              Privacy
            </Link>{" "}
            ·{" "}
            <Link href="/terms" className="inline-flex min-h-11 items-center px-2 hover:text-text">
              Terms
            </Link>
          </p>
        </div>
      </div>
    );
  }
  return (
    // on a phone the sky's row is just the sky and the sheet takes the rest: with stretched rows a short page (a bad reset
    // link) left a gap, and the sheet's rounded top no longer rose over the sky
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-bg lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-none">
      {/* phone: a stretch of the night with the cast, the form rising over it */}
      <div className="relative isolate h-[clamp(17rem,42svh,24rem)] overflow-hidden bg-night-ground lg:hidden">
        {/* the sky ends where the form's sheet begins, so nobody walks behind it */}
        <div className="absolute inset-x-0 top-0 bottom-8">
          <NightSky stage="strip" />
        </div>
        <Link href="/" className="absolute top-4 left-5 z-10 rounded-full" aria-label="Skylings home">
          <BrandLockup markClassName="h-8 w-8" priority light />
        </Link>
      </div>

      <div className="relative z-10 -mt-8 flex flex-col rounded-t-[2rem] bg-bg px-6 pt-8 pb-8 sm:px-10 lg:mt-0 lg:rounded-none lg:pt-10">
        <Link href="/" className="hidden self-start rounded-full lg:inline-flex" aria-label="Skylings home">
          <BrandLockup markClassName="h-10 w-10" priority />
        </Link>
        <div className="flex flex-1 items-center">
          <div className="animate-rise mx-auto w-full max-w-sm py-4 lg:py-10">{children}</div>
        </div>
        <p className="text-center text-xs text-muted">
          Your data stays private to your account. ·{" "}
          <Link href="/privacy" className="hover:text-text">
            Privacy
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="hover:text-text">
            Terms
          </Link>
        </p>
      </div>

      {/* laptop: the whole night beside the form */}
      <aside className="relative isolate hidden overflow-hidden lg:block" aria-hidden>
        <NightSky stage="aside" />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-12">
          <p className="max-w-[18ch] font-display text-[2.75rem] leading-[1.1] font-medium tracking-[-0.035em] text-balance text-white">
            Five little ones, keeping your sky in order.
          </p>
          <p className="mt-4 max-w-[38ch] text-[1.0625rem] leading-relaxed text-white/75">Tap the sky. They like visitors.</p>
        </div>
      </aside>
    </div>
  );
}
