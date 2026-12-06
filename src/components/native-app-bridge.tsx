"use client";

import { useEffect } from "react";
import { listenForAppUrls } from "@/lib/native-app";
import { listenForPushOpens, syncNativePush } from "@/lib/native-push";

/**
 * Inside the iPhone app only: receives the sign-in code and universal links, keeps this phone's notification token in step with
 * the server, and opens the page a tapped notification names. Renders nothing; on the web it does nothing.
 */
export function NativeAppBridge() {
  useEffect(() => {
    const stops = [listenForAppUrls(), syncNativePush(), listenForPushOpens((path) => window.location.assign(path))];
    return () => stops.forEach((s) => s());
  }, []);
  return null;
}
