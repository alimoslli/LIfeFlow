"use client";

import { useEffect } from "react";
import { listenForAppUrls } from "@/lib/native-app";

/** Inside the iPhone app only: receives the sign-in code and universal links. Renders nothing; on the web it does nothing. */
export function NativeAppBridge() {
  useEffect(() => listenForAppUrls(), []);
  return null;
}
