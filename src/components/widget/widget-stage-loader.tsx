"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { isNativeApp } from "@/lib/native-app";

// The widget's picture-maker is loaded only inside the iPhone app (nowhere else is there a widget), after the page has settled.
const Stage = dynamic(() => import("@/lib/widget-render").then((m) => m.WidgetFrameStage), { ssr: false });

export function WidgetStageLoader({ companion }: { companion?: string | null }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (isNativeApp()) void Promise.resolve().then(() => setOn(true));
  }, []);
  return on ? <Stage companion={companion} /> : null;
}
