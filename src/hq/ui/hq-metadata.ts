import type { Metadata, Viewport } from "next";
import { onHqHost } from "@/server/auth/hq-request";

/** Headquarters on his phone (owner, 2026-11-29): its own name, icon and installed app. On its own address the app starts at "/". */
export async function hqMetadata(): Promise<Metadata> {
  return {
    title: { default: "Headquarters", template: "%s · Headquarters" },
    robots: { index: false, follow: false },
    manifest: (await onHqHost()) ? "/hq/manifest-own.webmanifest" : "/hq/manifest.webmanifest",
    applicationName: "LifeFlow HQ",
    appleWebApp: { capable: true, title: "HQ", statusBarStyle: "black-translucent" },
    icons: {
      icon: [{ url: "/hq/icon-192.png", sizes: "192x192", type: "image/png" }],
      apple: [{ url: "/hq/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
  };
}

// The browser bar follows the device's light or dark, like the app (literal values: the theme-color meta needs them).
export const hqViewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8fb" },
    { media: "(prefers-color-scheme: dark)", color: "#152643" },
  ],
};
