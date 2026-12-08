import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isShellAgent } from "@/lib/shell-route";
import { assistantProfile } from "@/lib/assistant";
import { macAppDownloadUrl, macShowLink, type ShowChoice } from "@/lib/mac-app";
import { Card } from "@/components/ui/surface";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { requireUser } from "@/server/auth/current-user";
import { SettingsHeader } from "../settings-header";

export const metadata: Metadata = { title: "On your Mac" };

function Choice({
  title,
  detail,
  on,
  off,
  testid,
}: {
  title: string;
  detail: string;
  on: { label: string; choice: ShowChoice };
  off: typeof on;
  testid: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-[1.25rem] bg-surface-2 p-4" data-testid={testid}>
      <div>
        <p className="text-[0.9375rem] font-medium">{title}</p>
        <p className="mt-0.5 text-sm text-text-2">{detail}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {/* the page can't see the app (it runs in the browser), so each choice is an action that is sent to it, never a lit switch */}
        <a href={macShowLink(on.choice)} className="lf-sb lf-sb-sun lf-sb-sm" data-testid={`${testid}-on`}>
          {on.label}
        </a>
        <a href={macShowLink(off.choice)} className="lf-sb lf-sb-app lf-sb-sm" data-testid={`${testid}-off`}>
          {off.label}
        </a>
      </div>
    </div>
  );
}

/**
 * "On your Mac" (owner, 2026-12-02): the easy switch from inside LifeFlow. It sends lifeflow://show links that LifeFlow for Mac
 * handles (exact known values only; desktop/src/calm.cjs), and says how to get the app.
 */
export default async function OnYourMac() {
  // not part of the iPhone app (its door is hidden there too)
  if (isShellAgent((await headers()).get("user-agent"))) notFound();
  const user = await requireUser();
  const name = assistantProfile(user.preferences, user.timezone).name;
  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader title="On your Mac" />
      <Card className="flex flex-col gap-4 p-6">
        <h2 className="font-display text-[1.625rem] leading-tight font-medium tracking-tight">Bring {name} to your desktop</h2>
        <p className="text-[0.9375rem] leading-relaxed text-text-2">
          Skylings for Mac keeps {name} on your screen, with a small day box that is your wheel and your timeline. These buttons work on the Mac you are using
          now, with the app installed. If nothing happens, the app isn&apos;t installed yet, or isn&apos;t running: download it below and open it once.
        </p>
        <Choice
          testid="mac-skyling"
          title={`${name} on my desktop`}
          detail="Shows or hides your skyling on this Mac."
          on={{ label: "Show on my desktop", choice: { skyling: true } }}
          off={{ label: "Hide", choice: { skyling: false } }}
        />
        <Choice
          testid="mac-box"
          title="My day box"
          detail="Your wheel that opens into your timeline, in one small box. It sits on your desktop like a widget, and other apps can cover it."
          on={{ label: "Show on my desktop", choice: { box: true } }}
          off={{ label: "Hide", choice: { box: false } }}
        />
        <Choice
          testid="mac-look"
          title="Look when I ask"
          detail={`Press ⌥ Z, or press and hold ${name}, and ${name} looks at the screen under your pointer, only then, only that one picture, and keeps nothing. Everything you want it to look at stays in your hands: you can circle just a part. While Skylings is running, ⌥ Z no longer types its special character (Ω on a US keyboard). Off: no key, no looking.`}
          on={{ label: "Turn on", choice: { look: true } }}
          off={{ label: "Turn off", choice: { look: false } }}
        />
        <Choice
          testid="mac-top"
          title={`Keep ${name} on top`}
          detail="On: your skyling stays above your other apps. Off: other apps cover it like any window."
          on={{ label: "Keep on top", choice: { top: true } }}
          off={{ label: "Let apps cover it", choice: { top: false } }}
        />
      </Card>
      <Card className="flex flex-col gap-3 p-6">
        <h2 className="font-display text-[1.375rem] leading-tight font-medium tracking-tight">Don&apos;t have it yet?</h2>
        <p className="text-[0.9375rem] leading-relaxed text-text-2">
          Download Skylings for Mac, open it and tap Connect. It starts when your Mac does, so your skyling is always where you left it. You can bring either
          back from here, from the menu bar&apos;s sun, or by right-clicking your skyling.
        </p>
        <div>
          <a href={macAppDownloadUrl()} className="lf-sb lf-sb-sun lf-sb-sm inline-flex items-center gap-2" data-testid="mac-download">
            <PixelIcon name="download" className="h-4 w-4" />
            Download for Mac
          </a>
        </div>
      </Card>
    </div>
  );
}
