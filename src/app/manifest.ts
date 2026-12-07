import type { MetadataRoute } from "next";
import { onHqHost } from "@/server/auth/hq-request";
import { hqManifest } from "@/hq/ui/hq-manifest";

// Read per request: Headquarters' address gets its own manifest.
export const dynamic = "force-dynamic";

/** Lets phones install LifeFlow to the home screen and open it full-screen like a native app. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // Headquarters' own address installs as Headquarters, never as the customer app (owner, 2026-12-07).
  if (await onHqHost()) return hqManifest();
  return {
    id: "/",
    name: "LifeFlow",
    short_name: "LifeFlow",
    description: "Your whole week on one calm sky, with a little skyling who keeps an eye on it.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // theme_color tints the system bars; background_color is the launch screen behind the first paint (the app's page color).
    theme_color: "#1f63bd",
    background_color: "#f6f8fb",
    categories: ["productivity", "finance", "education"],
    icons: [
      { src: "/brand/lifeflow-mark-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/lifeflow-mark-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/lifeflow-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the home-screen icon (Android; iOS ignores shortcuts).
    shortcuts: [
      {
        name: "Ask your skyling",
        short_name: "Skyling",
        url: "/jarvis",
        icons: [{ src: "/icons/shortcut-jarvis.png", sizes: "96x96", type: "image/png" }],
      },
      { name: "Add to-do", short_name: "To-do", url: "/tasks?add=todo", icons: [{ src: "/icons/shortcut-todo.png", sizes: "96x96", type: "image/png" }] },
      {
        name: "Log spending",
        short_name: "Spending",
        url: "/money?add=spending",
        icons: [{ src: "/icons/shortcut-spending.png", sizes: "96x96", type: "image/png" }],
      },
    ],
    // Share photos, PDFs and text from other apps into the Smart inbox (Android/Chrome; iOS doesn't support this).
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: { title: "title", text: "text", url: "url", files: [{ name: "files", accept: ["image/*", "application/pdf"] }] },
    },
    // Shown in the richer install dialog on Android and desktop Chrome.
    screenshots: [
      { src: "/screenshots/today-phone.png", sizes: "780x1688", type: "image/png", form_factor: "narrow", label: "Today: your plan, money and what's next" },
      { src: "/screenshots/money-phone.png", sizes: "780x1688", type: "image/png", form_factor: "narrow", label: "Money: available now, spending and bills" },
      { src: "/screenshots/today-wide.png", sizes: "1440x900", type: "image/png", form_factor: "wide", label: "LifeFlow on a computer" },
    ],
  };
}
