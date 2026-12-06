"use client";

import { useEffect } from "react";
import { listenForAppUrls } from "@/lib/native-app";
import { startNativeServices } from "@/lib/native-bind";
import { listenForPushOpens } from "@/lib/native-push";

/**
 * Inside the iPhone app only: receives the sign-in code and universal links, opens the page a tapped notification names, and starts what
 * the app does for the signed-in account (notification token, Apple Health totals, the home-screen widget's line), after telling the app who
 * that is (lib/native-bind.ts). Renders nothing; on the web it does nothing.
 */
export function NativeAppBridge() {
  useEffect(() => {
    const stops = [listenForAppUrls(), listenForPushOpens((path) => window.location.assign(path)), startNativeServices()];
    return () => stops.forEach((s) => s());
  }, []);
  return null;
}
