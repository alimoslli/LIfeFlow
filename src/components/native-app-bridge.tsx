"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { isNativeApp, listenForAppUrls } from "@/lib/native-app";
import { resaveThisBrowser } from "@/lib/push-client";
import { ensureNativeServices, restartAfterPhonesReset } from "@/lib/native-bind";
import { listenForPushOpens } from "@/lib/native-push";

/**
 * Inside the iPhone app: receives the sign-in code and universal links, opens the page a tapped notification names, and starts what
 * the app does for the signed-in account (notification token, Apple Health totals, the home-screen widget's line), after telling the app who
 * that is (lib/native-bind.ts). Renders nothing; on the web it does nothing.
 */
export function NativeAppBridge() {
  const pathname = usePathname();
  useEffect(() => {
    const stops = [listenForAppUrls(), listenForPushOpens((path) => window.location.assign(path))];
    const onVisible = () => document.visibilityState === "visible" && ensureNativeServices(window.location.pathname, "return");
    document.addEventListener("visibilitychange", onVisible);
    const onPhonesReset = () => void (isNativeApp() ? restartAfterPhonesReset() : resaveThisBrowser());
    window.addEventListener("lf:phones-reset", onPhonesReset);
    return () => {
      stops.forEach((s) => s());
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("lf:phones-reset", onPhonesReset);
    };
  }, []);
  // Once on load (wherever it loads: signed out, that's the cleanup), then on page changes until they are running: signing in moves to
  // Today without reloading this page.
  const loaded = useRef(false);
  useEffect(() => {
    ensureNativeServices(pathname, loaded.current ? "nav" : "load");
    loaded.current = true;
  }, [pathname]);
  return null;
}
