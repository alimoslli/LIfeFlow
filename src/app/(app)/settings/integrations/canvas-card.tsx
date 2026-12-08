"use client";
import { useSyncExternalStore } from "react";
import { inShellApp } from "@/lib/shell-route";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { ActionButton, ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Badge, Card } from "@/components/ui/surface";
import { connectCanvasAction, connectCanvasFeedAction, disconnectCanvasAction, syncCanvasAction } from "./actions";

type Connection = { host: string | null; status: string; lastSynced: string | null; error: string | null; via: "feed" | "token" };

/** Canvas, read-only: the Calendar Feed link (works for every student) or, where the school allows it, an access token. */
export function CanvasCard({ connection }: { connection: Connection | null }) {
  // Inside the iPhone app Canvas just opens (in Safari); "in a web browser" is only for the website. The server draws the website's words.
  const inApp = useSyncExternalStore(
    () => () => {},
    inShellApp,
    () => false,
  );
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-surface-2">
            <PixelIcon name="class" className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-medium">Canvas</h2>
            <p className="text-xs text-muted">Classes and assignments</p>
          </div>
        </div>
        <Badge tone={connection ? (connection.status === "error" ? "danger" : "success") : "neutral"}>
          {connection ? (connection.status === "error" ? "Needs attention" : "Connected") : "Not connected"}
        </Badge>
      </div>
      {connection ? (
        <div className="mt-4 flex flex-col gap-3">
          <p className="text-sm text-muted">
            <span className="text-text">{connection.host}</span> · {connection.via === "feed" ? "Calendar Feed" : "Access token"} ·{" "}
            {connection.lastSynced ? `Updated ${connection.lastSynced}` : "Not updated yet"}
          </p>
          {connection.error && <p className="text-sm text-danger">{connection.error}</p>}
          <div className="flex flex-wrap gap-2">
            <ActionButton action={syncCanvasAction} title="Sync Canvas now" className="lf-sb lf-sb-app lf-sb-sm">
              <PixelIcon name="sync" className="h-4 w-4" /> Sync now
            </ActionButton>
            <ActionButton
              action={disconnectCanvasAction}
              confirm="Disconnect Canvas? Your classes and assignments stay."
              title="Disconnect Canvas"
              className="inline-flex min-h-11 items-center rounded-full px-4 text-sm text-muted hover:text-danger"
            >
              Disconnect
            </ActionButton>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <ActionForm action={connectCanvasFeedAction}>
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-text-2">
              <li>{inApp ? "Open Canvas and go to Calendar." : "Open Canvas in a web browser and go to Calendar."}</li>
              <li>Choose Calendar Feed (bottom of the right side) and copy the link.</li>
              <li>Paste it here. Skylings only reads your due dates and class events.</li>
            </ol>
            <Field label="Calendar Feed link" htmlFor="cv-feed">
              <Input
                id="cv-feed"
                name="feed"
                required
                type="url"
                inputMode="url"
                placeholder="https://…/feeds/calendars/user_….ics"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
              />
            </Field>
            <SubmitButton className="self-start">Connect Canvas</SubmitButton>
          </ActionForm>
          <details className="group rounded-2xl bg-surface-2 px-4 py-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Use an access token instead</summary>
            <ActionForm action={connectCanvasAction} className="mt-2">
              <p className="text-sm text-text-2">If your school allows it: in Canvas, Account, Settings, New access token.</p>
              <Field label="Your school's Canvas address" htmlFor="cv-url">
                <Input id="cv-url" name="url" required placeholder="canvas.myschool.edu" autoCapitalize="none" autoCorrect="off" />
              </Field>
              <Field label="Access token" htmlFor="cv-token">
                <Input id="cv-token" name="token" required type="password" autoComplete="off" />
              </Field>
              <SubmitButton className="self-start">Connect</SubmitButton>
            </ActionForm>
          </details>
        </div>
      )}
    </Card>
  );
}
