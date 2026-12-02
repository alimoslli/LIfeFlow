"use client";
import { ShellProvider } from "@/components/shell/app-shell";
import type { CompanionKey } from "@/lib/companions";
import "./desktop.css";

/** The shell's context for LifeFlow for Mac's windows, built here because a server layout can't pass it a function. */
export function DesktopShell({
  name,
  firstName,
  aiConsent,
  tz,
  companion,
  skyling,
  children,
}: {
  name: string;
  firstName: string;
  aiConsent: boolean;
  tz: string;
  companion?: string | null;
  skyling: CompanionKey | null;
  children: React.ReactNode;
}) {
  return (
    <ShellProvider value={{ openJarvis: () => {}, assistantName: name, firstName, aiConsent, tz, companion, skyling }}>
      <div className="lf-glass lf-desktop" data-lf-desktop>
        {children}
      </div>
    </ShellProvider>
  );
}
