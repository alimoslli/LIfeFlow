import type { Metadata, Viewport } from "next";
import { notFound, redirect } from "next/navigation";
import { onHqHost } from "@/server/auth/hq-request";
import { currentAdmin } from "@/server/auth/require-admin";
import { hqMetadata, hqViewport } from "@/hq/ui/hq-metadata";
import { BrandLockup } from "@/components/brand/brand-mark";
import { SkyScene } from "@/components/sky/sky-scene";
import "@/hq/ui/hq.css";
import { HqSignInForm } from "./hq-sign-in-form";

export const generateMetadata = (): Promise<Metadata> => hqMetadata();
export const viewport: Viewport = hqViewport;
export const dynamic = "force-dynamic";

/**
 * Headquarters' own sign-in screen (owner's yes, 2026-12-01). It exists only on the HQ address (HQ_HOST); on LifeFlow's own
 * address it is a 404. Already signed in as the owner: straight to Headquarters.
 */
export default async function HqSignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await onHqHost())) notFound();
  if (await currentAdmin()) redirect("/");
  const failed = (await searchParams).error !== undefined;
  // The fallback lives on the main address (APP_URL); without one there is nothing to link to.
  const app = process.env.APP_URL?.trim();
  const fallbackHref = app ? `${new URL(app).origin}/hq-handoff` : null;
  return (
    <div className="hq-app lf-glass">
      <SkyScene tz="UTC" />
      <main className="hq-main flex min-h-dvh flex-col items-center justify-center">
        <div className="w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-soft">
          <BrandLockup className="justify-center" priority />
          <h1 className="mt-4 text-2xl font-semibold">Headquarters</h1>
          <p className="mt-1 text-sm opacity-80">
            LifeFlow, run from your phone.
            <br />
            Only you can open it.
          </p>
          <HqSignInForm fallbackHref={fallbackHref} failed={failed} />
        </div>
      </main>
    </div>
  );
}
