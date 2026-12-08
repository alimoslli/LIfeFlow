import type { Metadata } from "next";
import { requireUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Skylings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * One picture for the iPhone widget (the native fallback when the web view cannot draw its own frames, docs/adr/0040): the real day
 * clock at one size and moment, outside the app's shell, with no chrome, no splash (proxy.ts) and a see-through page. Signed out
 * there is nothing here: the proxy and `requireUser` send to sign-in, and it is in no sitemap.
 */
export default async function WidgetFrameLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <style>{`html,body{background:transparent!important;margin:0;overflow:hidden}`}</style>
      {children}
    </>
  );
}
