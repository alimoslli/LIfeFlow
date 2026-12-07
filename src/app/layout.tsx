import { liveBuild } from "@/lib/app-version";
import { ErrorReporter } from "@/components/error-reporter";
import { NativeAppBridge } from "@/components/native-app-bridge";
import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { TEXT_COOKIE, THEME_COOKIE, parseTextSize, parseTheme } from "@/lib/theme";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import { Splash, SPLASH_SCRIPT } from "@/components/motion/splash";
import "./globals.css";
// the sky buttons and skyling pieces are used on every page (owner, 2026-11-10)
import "@/components/skylings/skylings.css";
import { isShellAgent } from "@/lib/shell-route";
import { VISIT_SCRIPT } from "@/lib/chat-session";
import { appUrl, siteUrl } from "@/lib/site-host";
import { requestHostClass } from "@/server/site-request";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Day Sky (v3): a soft, warm serif for titles.
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"] });

/** The address pages are measured against: the website's on the website, the app's everywhere else (SITE_HOST off: today's single address). */
export async function generateMetadata(): Promise<Metadata> {
  const cls = await requestHostClass();
  return {
    ...baseMetadata,
    metadataBase: new URL(cls === "site" || cls === "www" ? siteUrl() : appUrl()),
    ...(cls === "app" || cls === "hq" ? { robots: { index: false, follow: false } } : {}),
  };
}

const baseMetadata: Metadata = {
  title: { default: "Skylings", template: "%s · Skylings" },
  description:
    "Skylings puts your calendar, tasks, schedules, money, goals, habits and health on one calm sky, with a little skyling who keeps an eye on your day.",
  applicationName: "Skylings",
  appleWebApp: { capable: true, title: "Skylings", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/brand/lifeflow-mark-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/lifeflow-mark-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/brand/lifeflow-apple-touch.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: "Skylings",
    title: "Skylings: your whole week on one sky",
    description: "Your whole week on one calm sky, with a little skyling who keeps an eye on it.",
    images: [{ url: "/brand/lifeflow-social.png", width: 1200, height: 630, alt: "Skylings" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Skylings: your whole week on one sky",
    description: "Your whole week on one calm sky, with a little skyling who keeps an eye on it.",
    images: ["/brand/lifeflow-social.png"],
  },
  formatDetection: { telephone: false },
};

const THEME_COLORS = { light: "#f6f8fb", dark: "#152643" };

/** Browser chrome color follows the chosen theme (or the device setting). */
export async function generateViewport(): Promise<Viewport> {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return {
    viewportFit: "cover",
    // The on-screen keyboard resizes the layout, so fixed bars and the composer stay above it.
    interactiveWidget: "resizes-content",
    themeColor:
      theme === "system"
        ? [
            { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
            { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
          ]
        : THEME_COLORS[theme],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const textSize = parseTextSize(jar.get(TEXT_COOKIE)?.value);
  // The landing page for signed-out visitors has no app to load, so it skips the splash.
  const h = await headers();
  const landing = h.get("x-lf-landing") === "1";
  const shell = isShellAgent(h.get("user-agent"));
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-theme={theme === "system" ? undefined : theme}
      data-text={textSize === "default" ? undefined : textSize}
      data-build={liveBuild() || undefined}
      data-lf-shell={shell ? "" : undefined}
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        {!landing && <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />}
        {/* marks a new visit before the first paint, so an old chat never shows (lib/chat-session.ts) */}
        <script dangerouslySetInnerHTML={{ __html: VISIT_SCRIPT }} />
        {!landing && <Splash />}
        <ErrorReporter />
        <NativeAppBridge />
        {children}
      </body>
    </html>
  );
}
