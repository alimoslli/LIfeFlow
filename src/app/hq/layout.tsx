import type { Metadata, Viewport } from "next";
import { requireAdmin } from "@/server/auth/require-admin";
import { getSessionUser } from "@/server/auth/current-user";
import { hqMetadata, hqViewport } from "@/hq/ui/hq-metadata";
import { SkyScene } from "@/components/sky/sky-scene";
import "@/hq/ui/hq.css";

export const generateMetadata = (): Promise<Metadata> => hqMetadata();
export const viewport: Viewport = hqViewport;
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
