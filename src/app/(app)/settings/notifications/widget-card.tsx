"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { isNativeApp } from "@/lib/native-app";
import { inShellApp } from "@/lib/shell-route";
import { removeWidgetFromThisPhone, turnWidgetOnForThisPhone, widgetIsOff } from "@/lib/native-widget";

/**
 * "Widget on this phone": inside the iPhone app, says whether the widget is on and lets the person take it off or put it back. It makes
 * its own key without asking (owner, 2026-12-07); Remove ends that key, so the widget shows "Open Skylings" until it is turned on again.
 * Outside the app it only says where the widget lives.
 */
export function WidgetOnThisPhone() {
  const router = useRouter();
  const [native, setNative] = useState(false);
  const [shell, setShell] = useState(false);
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // read from the phone's own state after the page is up (never during the server render)
    void Promise.resolve().then(() => {
      setNative(isNativeApp());
      setShell(inShellApp());
      setOff(widgetIsOff());
    });
  }, []);

  const howToAdd = "To add it, press and hold an empty spot on your Home Screen, tap +, then find Skylings.";
  if (!native && shell)
    return (
      <p className="text-sm text-text-2" data-testid="widget-state" data-state="shell">
        {howToAdd}
      </p>
    );
  if (!native)
    return (
      <p className="text-sm text-text-2" data-testid="widget-state" data-state="web">
        Your day on the home screen and the Lock Screen comes with the iPhone app. Add it from your widgets once you are in the app.
      </p>
    );
  return (
    <div data-testid="widget-state" data-state={off ? "off" : "on"}>
      <p className={`mb-3 text-sm ${off ? "text-text-2" : "text-success"}`}>
        {off ? "The widget is off on this phone." : "The widget is on. It shows your next class, shift or due date, with no money or places."}
      </p>
      {off ? null : <p className="mb-3 text-sm text-text-2">{howToAdd}</p>}
      <Button
        variant={off ? "primary" : "ghost"}
        loading={busy}
        className="min-h-11"
        onClick={async () => {
          setBusy(true);
          try {
            if (off) {
              await turnWidgetOnForThisPhone();
              setOff(false);
              toast("The widget is on again.");
            } else {
              await removeWidgetFromThisPhone();
              setOff(true);
              toast("The widget was removed from this phone.");
            }
            router.refresh();
          } finally {
            setBusy(false);
          }
        }}
      >
        <PixelIcon name={off ? "clock" : "trash"} className="h-4 w-4" /> {off ? "Turn the widget on" : "Remove from this phone"}
      </Button>
    </div>
  );
}
