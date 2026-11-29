import type { Metadata, Viewport } from "next";
import { requireAdmin } from "@/server/auth/require-admin";
import { getSessionUser } from "@/server/auth/current-user";
import { SkyScene } from "@/components/sky/sky-scene";
import "@/hq/ui/hq.css";

/** Headquarters on his phone (owner, 2026-11-29; Track 1 step 2): its own name, icon and installed app at /hq. */
export const metadata: Metadata = {
  title: { default: "Headquarters", template: "%s · Headquarters" },
  robots: { index: false, follow: false },
  manifest: "/hq/manifest.webmanifest",
  applicationName: "LifeFlow HQ",
  appleWebApp: { capable: true, title: "HQ", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/hq/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/hq/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};
// The browser bar follows the device's light or dark, like the app (literal values: the theme-color meta needs them).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8fb" },
    { media: "(prefers-color-scheme: dark)", color: "#152643" },
  ],
};
export const dynamic = "force-dynamic";

/**
 * Owner-only, like /admin (ADR 0022): anyone else gets a 404. Every page and action checks again itself. HQ is one screen
 * (ONE-SCREEN.md): no dock and no tabs, just the sky behind it.
 */
export default async function HqLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const user = await getSessionUser();
  return (
    <div className="hq-app lf-glass">
      <SkyScene tz={user?.timezone || "UTC"} />
      <main className="hq-main">{children}</main>
    </div>
  );
}
