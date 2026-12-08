"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { restoreAction } from "@/app/(app)/trash-actions";
import { undoAddedAction } from "@/app/(app)/add-actions";
import { useShell } from "@/components/shell/app-shell";
import { CompanionGlyph } from "@/components/sky/companion-glyph";
import { ownsNight } from "@/lib/companions";
import { landedWords, type Added } from "@/lib/added";
import { cn } from "@/lib/utils";
import { PixelIcon } from "@/components/pixel/pixel-icon";

export type Toast = {
  id: number;
  text: string;
  tone: "success" | "danger" | "info";
  undo?: string;
  action?: { label: string; run: () => Promise<void> | void };
  /** Said by the skyling in its own words, with its picture and name; its action (Undo) is the quiet button beside the words. */
  by?: "skyling";
};

let items: Toast[] = [];
let next = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows a short message at the bottom of the screen. With `undo` (a trash id), offers Undo. */
export function toast(text: string, opts: { tone?: Toast["tone"]; undo?: string; action?: Toast["action"]; by?: Toast["by"] } = {}) {
  const t: Toast = { id: next++, text, tone: opts.tone ?? "success", undo: opts.undo, action: opts.action, by: opts.by };
  items = [...items.slice(-2), t];
  emit();
  return t.id;
}
/**
 * The landed step (owner, 2026-12-06): when something was added, the skyling says so in its own words and Undo takes back exactly
 * that one thing for real (`undoAddedAction`), never a bare link.
 */
export function landed(a: Added) {
  return toast(landedWords(a), {
    by: "skyling",
    action: {
      label: "Undo",
      run: async () => {
        const r = await undoAddedAction(a.kind, a.id).catch(() => null);
        toast(r?.ok ? "Took that back." : (r?.error ?? "Couldn't take that back."), { tone: r?.ok ? "success" : "danger", by: "skyling" });
      },
    },
  });
}
const dismiss = (id: number) => {
  items = items.filter((t) => t.id !== id);
  emit();
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** After a delete that navigates away (e.g. a note), the next page shows the Undo toast via ?undo=<trashId>. */
function UndoFromQuery() {
  const router = useRouter();
  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get("undo");
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
    toast("Moved to trash.", { undo: id });
    url.searchParams.delete("undo");
    router.replace(url.pathname + url.search, { scroll: false });
  }, [router]);
  return null;
}

export function Toaster() {
  const list = useSyncExternalStore(
    subscribe,
    () => items,
    () => items,
  );
  return (
    <>
      <UndoFromQuery />
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-[80] flex flex-col items-center gap-2 px-4 lg:bottom-6"
      >
        {list.map((t) => (
          <ToastItem key={t.id} t={t} />
        ))}
      </div>
    </>
  );
}

function ToastItem({ t }: { t: Toast }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const ms = t.undo || t.action ? 8000 : t.tone === "danger" ? 7000 : 4000;
    const h = setTimeout(() => dismiss(t.id), ms);
    return () => clearTimeout(h);
  }, [t]);
  const glyph = t.tone === "danger" ? "alert" : "check";
  if (t.by === "skyling") return <SkylingToast t={t} busy={busy} setBusy={setBusy} />;
  return (
    <div
      role={t.tone === "danger" ? "alert" : "status"}
      className="lf-toast pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-text px-4 py-3 text-sm text-bg shadow-lift"
    >
      <PixelIcon name={glyph} className={cn("h-4 w-4 shrink-0", t.tone === "danger" ? "text-danger" : "text-success")} />
      <span className="min-w-0 flex-1">{t.text}</span>
      {t.undo && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await restoreAction(t.undo!);
            dismiss(t.id);
            toast(r?.ok ? (r.message ?? "Restored.") : (r?.error ?? "Couldn't undo."), { tone: r?.ok ? "success" : "danger" });
            // an undo that worked has already brought the refreshed page back with its answer; only a failed one asks again
            if (!r?.ok) router.refresh();
          }}
          className="flex items-center gap-1 rounded-full bg-bg/15 px-3 py-1 font-medium disabled:opacity-60"
        >
          <PixelIcon name="undo" className="h-4 w-4" /> Undo
        </button>
      )}
      {t.action && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            dismiss(t.id);
            await t.action!.run();
          }}
          className="flex items-center gap-1 rounded-full bg-bg/15 px-3 py-1 font-medium disabled:opacity-60"
        >
          <PixelIcon name="undo" className="h-4 w-4" /> {t.action.label}
        </button>
      )}
      <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
        <PixelIcon name="close" className="h-4 w-4" />
      </button>
    </div>
  );
}

/** The skyling's own words at the bottom of the screen: its picture, its name, what it did, and Undo as a quiet button. */
function SkylingToast({ t, busy, setBusy }: { t: Toast; busy: boolean; setBusy: (b: boolean) => void }) {
  const { skyling, assistantName } = useShell();
  return (
    <div
      role={t.tone === "danger" ? "alert" : "status"}
      data-testid="landed"
      className="lf-toast pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-surface px-3 py-2.5 text-sm text-text shadow-lift ring-1 ring-border/70"
    >
      <CompanionGlyph companion={skyling ?? "ray"} night={ownsNight(skyling ?? "ray")} pose="idle" className="lf-pixel h-8 w-8 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">{assistantName}</span>
        <span className="block text-[0.9375rem] leading-snug">{t.text}</span>
      </span>
      {t.action && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            dismiss(t.id);
            await t.action!.run();
          }}
          className="lf-sb lf-sb-app lf-sb-sm shrink-0"
        >
          <PixelIcon name="undo" className="h-4 w-4" /> {t.action.label}
        </button>
      )}
      <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="tap shrink-0 text-muted hover:text-text">
        <PixelIcon name="close" className="h-4 w-4" />
      </button>
    </div>
  );
}
