"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { listenForAppUrls } from "@/lib/native-app";
import { ensureNativeServices } from "@/lib/native-bind";
import { listenForPushOpens } from "@/lib/native-push";

/**
 * Inside the iPhone app only: receives the sign-in code and universal links, opens the page a tapped notification names, and starts what
 * the app does for the signed-in account (notification token, Apple Health totals, the home-screen widget's line), after telling the app who
 * that is (lib/native-bind.ts). Renders nothing; on the web it does nothing.
 */
export function NativeAppBridge() {
  const pathname = usePathname();
  useEffect(() => {
    const stops = [listenForAppUrls(), listenForPushOpens((path) => window.location.assign(path))];
    const onVisible = () => document.visibilityState === "visible" && ensureNativeServices();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stops.forEach((s) => s());
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  // Every page change, until they are running: signing in moves to Today without reloading this page.
  useEffect(() => ensureNativeServices(pathname), [pathname]);
  return null;
}
