"use client";
import { showStop } from "@/lib/today-stop";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { useShell } from "@/components/shell/app-shell";
import { useNewDay } from "@/components/jarvis/use-new-day";
import { currentChat, forgetChat, joinNewVisit, onChatChanged, rememberChat, settleNewVisit, takeNewVisit } from "@/lib/chat-session";
import { setAiConsentAction } from "@/app/(app)/settings/actions";
import { undoChatToolsAction } from "@/app/(app)/jarvis/actions";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { SkylingSprite } from "@/components/skylings/sprite";
import { cheerSkylings } from "@/components/skylings/night";
import { skylingDoes } from "@/components/skylings/activity";
import { OFFER_REPLIES, offersToAct, UNDOABLE_TOOLS } from "@/components/jarvis/suggestions";
import { AI_CONSENT_NEEDED } from "@/lib/ai-consent";
import { isNarration } from "@/lib/narration";
import { savesSomething } from "@/lib/tool-saves";
import { cn } from "@/lib/utils";
import { PLAN_WEEK_ASK } from "@/lib/plan-week";

/**
 * The skyling answers right on Today (owner, 2026-11-10: "there's no different page for the assistant. You just type it
 * below the timeline ... we want to see it being added to the timeline"). The bar under the sky sends through the same
 * chat (/api/jarvis/chat: its limits, AI permission and saved conversation), the answer streams into a card under the bar,
 * and what it saves lands on the sky at once. "Open the chat" keeps the whole conversation one tap away.
 */
type Tool = { callId: string; name: string; label: string; status: "running" | "ok" | "error"; summary?: string; viewAt?: string };
type Confirm = {
  actionId: string;
  callId?: string;
  tool?: string;
  summary: string;
  status: "pending" | "working" | "done" | "cancelled" | "failed";
  result?: string;
};
export type TodayReply = {
  question: string;
  text: string;
  kept: boolean;
  tools: Tool[];
  confirmations: Confirm[];
  streaming: boolean;
  error?: string;
  /** AI isn't allowed yet: the card asks first, with the chat's own words. */
  askAi?: boolean;
  /** "Not now" on an offer, or Undo done: the chips go. */
  settled?: boolean;
  undoNote?: string;
};
type State = { reply: TodayReply | null; conversationId: string | null; busy: boolean; owner: string | null; tz: string };

let state: State = { reply: null, conversationId: null, busy: false, owner: null, tz: "UTC" };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const patch = (fn: (r: TodayReply) => void) => {
  if (!state.reply) return;
  const r: TodayReply = { ...state.reply, tools: [...state.reply.tools], confirmations: [...state.reply.confirmations] };
  fn(r);
  set({ reply: r });
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const SERVER: State = { reply: null, conversationId: null, busy: false, owner: null, tz: "UTC" };

/**
 * Whoever's Today this is. The answer lives in this app session's memory, which outlasts a sign-out and a sign-in, so an
 * answer from someone else is dropped here before anything shows it (owner's privacy rule: a shared device never shows the
 * last person's words). Rendered once on Today, so it covers the bar on a phone and the one under the wheel on a laptop.
 */
export function TodayOwner({ userId }: { userId: string }) {
  const { tz, skyling } = useShell();
  useLayoutEffect(() => {
    if (state.owner !== userId) set({ owner: userId, reply: null });
  }, [userId]);
  // the bar's sends read the chat this app is in, by the person's day (currentChat)
  useLayoutEffect(() => {
    if (state.tz !== tz) set({ tz });
  }, [tz]);
  // another window changed the app's chat: this bar carries on that one
  useEffect(() => onChatChanged(() => set({ conversationId: currentChat(tz) })), [tz]);
  // a chat is one day's: when the day changes while Today is open, the next message starts another
  useNewDay(tz, () => {
    forgetChat();
    set({ conversationId: null, reply: null });
  });
  return null;
}
export const useTodayChat = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER,
  );

const plainWords = async (res: Response) => ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "";

/** Sends one message and streams the answer into the card. `refresh` redraws Today (the sky shows what was saved). */
export async function askOnToday(message: string, refresh: () => void) {
  const text = message.trim();
  if (!text || state.busy) return;
  // the chat this app is in, not the one this bar showed last: a chat started elsewhere in the app is the one it carries on
  const conversationId = currentChat(state.tz);
  // it thinks while it works on your answer (owner, 2026-11-11: faces that react to your day)
  skylingDoes("think");
  set({ busy: true, reply: { question: text, text: "", kept: false, tools: [], confirmations: [], streaming: true } });
  let saved = false;
  // the chat this visit was in can be gone (deleted on another device): then the message starts a new chat, once
  let gone = false;
  try {
    const res = await fetch("/api/jarvis/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversationId, clientMessageId: crypto.randomUUID(), message: text, module: "home" }),
    });
    if (!res.ok || !res.body) {
      const words = [402, 403, 429, 503].includes(res.status) ? await plainWords(res) : "";
      if (words === AI_CONSENT_NEEDED) return patch((r) => void (r.askAi = true));
      return patch((r) => void (r.error = res.status === 401 ? "Please sign in again to keep going." : words || "That didn't go through. Try again."));
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const ev = JSON.parse(line) as {
          type: string;
          id?: string;
          delta?: string;
          callId?: string;
          name?: string;
          label?: string;
          ok?: boolean;
          summary?: string;
          viewAt?: string;
          actionId?: string;
          toolName?: string;
          message?: string;
        };
        if (ev.type === "conversation" && ev.id) {
          // the stamp says when this chat became the app's: a chat that carries on keeps its stamp
          if (ev.id !== conversationId) rememberChat(ev.id);
          set({ conversationId: ev.id });
        } else if (ev.type === "text")
          patch((r) => {
            if (r.kept) {
              r.text = `${r.text.trimEnd()}\n\n`;
              r.kept = false;
            }
            r.text += ev.delta ?? "";
          });
        else if (ev.type === "tool_start")
          patch((r) => {
            if (isNarration(r.text)) r.text = "";
            else if (r.text.trim()) r.kept = true;
            r.tools.push({ callId: ev.callId!, name: ev.name!, label: ev.label ?? "", status: "running" });
          });
        else if (ev.type === "tool_end") {
          patch((r) => {
            const i = r.tools.findIndex((t) => t.callId === ev.callId);
            if (i >= 0) r.tools[i] = { ...r.tools[i], status: ev.ok ? "ok" : "error", summary: ev.summary, viewAt: ev.viewAt };
          });
          // only what saves something counts; Today redraws once, at the end, so nothing jumps while it streams (COO,
          // 2026-11-10: lookups showed "✓ Done" and a refresh after each made Today jump)
          if (ev.ok && savesSomething(ev.name ?? "")) saved = true;
        } else if (ev.type === "confirmation")
          patch((r) => {
            const tool = r.tools.find((t) => t.callId === ev.callId)?.name ?? ev.toolName;
            r.tools = r.tools.filter((t) => t.callId !== ev.callId);
            r.confirmations.push({ actionId: ev.actionId!, callId: ev.callId, tool, summary: ev.summary ?? "", status: "pending" });
          });
        else if (ev.type === "error") {
          if (conversationId && /not found/i.test(ev.message ?? "")) gone = true;
          else patch((r) => void (r.error = ev.message ?? "Something went wrong. Try again."));
        }
      }
    }
  } catch {
    patch((r) => void (r.error = r.error ?? "The connection dropped. Open the chat to see the answer."));
  } finally {
    patch((r) => void (r.streaming = false));
    set({ busy: false });
    skylingDoes(null);
    if (saved) {
      refresh();
      cheerSkylings();
    }
  }
  if (gone) {
    forgetChat();
    set({ conversationId: null });
    return askOnToday(text, refresh);
  }
}

async function decide(actionId: string, decision: "confirm" | "cancel", refresh: () => void) {
  const mark = (status: Confirm["status"], result?: string) =>
    patch((r) => void (r.confirmations = r.confirmations.map((c) => (c.actionId === actionId ? { ...c, status, result } : c))));
  mark("working");
  const res = await fetch(`/api/jarvis/actions/${actionId}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ decision }),
  }).catch(() => null);
  const data = ((await res?.json().catch(() => null)) ?? {}) as { status?: string; message?: string; error?: string };
  if (!res?.ok) return mark("pending", data.error ?? "That didn't go through. Try again.");
  if (data.status === "executed") {
    mark("done", data.message ?? "Done.");
    refresh();
  } else mark(data.status === "cancelled" ? "cancelled" : "failed", data.message ?? (decision === "cancel" ? "Left as it was." : "That didn't work."));
}

async function undoLast(callIds: string[], refresh: () => void) {
  if (!state.conversationId) return;
  const r = await undoChatToolsAction(state.conversationId, callIds).catch(() => null);
  if (!r?.ok) return patch((x) => void (x.error = r?.error ?? "Couldn't undo that. Try again."));
  patch((x) => {
    x.settled = true;
    x.undoNote = r.message ?? "Took that back.";
  });
  refresh();
}

/**
 * "Plan my week →": one line of words, no box or badge (owner, 2026-12-03: "i hate boxes"). It asks the skyling, and the
 * plan comes back in plain lines with "Book it" and "Not now" (TodayReplyCard's week plan).
 */
export function PlanWeekLink({ className }: { className?: string }) {
  const router = useRouter();
  const { busy } = useTodayChat();
  return (
    <button
      type="button"
      data-testid="plan-week"
      disabled={busy}
      onClick={() => void askOnToday(PLAN_WEEK_ASK, () => router.refresh())}
      className={cn("inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[0.9375rem] font-medium text-accent", className)}
    >
      Plan my week <PixelIcon name="arrow" className="h-4 w-4" aria-hidden />
    </button>
  );
}

/** Under the bar: the answer, what was saved, its buttons, and the way into the whole chat. */
export function TodayReplyCard({ name, refresh, fill = false }: { name: string; refresh: () => void; fill?: boolean }) {
  const { reply, conversationId, busy } = useTodayChat();
  const { skyling } = useShell();
  if (!reply) return null;
  const saved = reply.tools.filter((t) => t.status === "ok" && savesSomething(t.name));
  const canUndo = (name?: string) => !!name && (UNDOABLE_TOOLS as readonly string[]).includes(name);
  // what a Confirm just saved can be taken back too (a booked week: owner's picture, "one line back, with Undo")
  const undoable = reply.settled
    ? []
    : [
        ...saved.filter((t) => canUndo(t.name)).map((t) => t.callId),
        ...reply.confirmations.filter((c) => c.status === "done" && c.callId && canUndo(c.tool)).map((c) => c.callId!),
      ];
  // the week plan (owner's yes on the picture, 2026-12-03): plain words, no box, "Book it" and "Not now", and once booked
  // only the one line that says so
  const week = reply.tools.some((t) => t.name === "plan_my_week") || reply.confirmations.some((c) => c.tool === "book_week_plan");
  const booked = week && reply.confirmations.some((c) => c.tool === "book_week_plan" && c.status === "done");
  const offer = !reply.streaming && !reply.settled && !reply.confirmations.some((c) => c.status === "pending") && offersToAct(reply.text);
  return (
    <section
      aria-label={`${name}'s answer`}
      data-testid="today-reply"
      className={cn(
        "lf-reply flex flex-col",
        week ? "px-1 py-1" : "rounded-[1.25rem] bg-surface px-4 py-3 shadow-soft ring-1 ring-border/60",
        // in the middle of a phone's Today the card keeps the middle's height and, under its top row, the answer and its
        // buttons scroll together, the buttons always after the words (COO, 2026-11-11, 432x768: Undo lay over the answer)
        fill && "h-full overflow-hidden py-2",
      )}
    >
      <div className="flex shrink-0 items-center gap-3">
        {/* what you asked, unless it's in the middle of Today, where there's no room to say it twice */}
        {fill ? (
          <span className="flex min-w-0 flex-1 items-center gap-2" data-testid="reply-skyling">
            <SkylingSprite companion={skyling} className="h-7 w-7 shrink-0" />
            <span className="text-[0.6875rem] font-bold tracking-[0.14em] text-sun-ink uppercase">{name}</span>
          </span>
        ) : (
          <p className="min-w-0 flex-1 truncate text-xs text-muted">You: {reply.question}</p>
        )}
        {conversationId && (
          <Link href="/jarvis" prefetch={false} className="shrink-0 text-sm font-medium text-accent">
            Open the chat
          </Link>
        )}
        <button
          type="button"
          onClick={() => set({ reply: null })}
          aria-label="Close the answer"
          className="tap -my-3 -mr-3 flex shrink-0 items-center justify-center text-muted hover:text-text"
        >
          <PixelIcon name="close" className="h-4 w-4" />
        </button>
      </div>
      <div className={cn(fill && "min-h-0 flex-1 overflow-y-auto overscroll-contain")}>
        <div data-testid="today-reply-body">
          {saved.length > 0 && !week && (
            <ul className="mt-1.5 flex flex-col gap-1" aria-label="Saved">
              {saved.map((t) => (
                <li key={t.callId} className="flex items-start gap-2 text-sm font-medium">
                  <PixelIcon name="check" className="mt-0.5 h-4 w-4" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{t.summary || t.label}</span>
                </li>
              ))}
            </ul>
          )}
          {booked ? null : reply.text ? (
            <p
              className={cn("mt-1.5 text-[0.9375rem] leading-snug whitespace-pre-line [overflow-wrap:anywhere]", !week && "line-clamp-6")}
              data-testid={week ? "week-plan" : undefined}
            >
              {reply.text}
            </p>
          ) : (
            reply.streaming && (
              <p className="mt-1.5 text-sm text-muted" role="status">
                {reply.tools.some((t) => t.status === "running") ? reply.tools.find((t) => t.status === "running")!.label || "Saving…" : `${name} is thinking…`}
              </p>
            )
          )}
          {reply.undoNote && <p className="mt-1.5 text-sm text-text-2">{reply.undoNote}</p>}
          {reply.confirmations.map((c) =>
            week && c.tool === "book_week_plan" ? (
              <div key={c.actionId} className="mt-3">
                {c.status === "pending" ? (
                  <>
                    {/* every session it would book, from their own records, one plain line each (QA, 2026-12-03) */}
                    <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]" data-testid="week-sessions">
                      {c.summary}
                    </p>
                    <div className="mt-3 flex items-center gap-5" role="group" aria-label="Book these sessions?">
                      <button type="button" onClick={() => void decide(c.actionId, "confirm", refresh)} className="lf-sb lf-sb-sun lf-sb-sm">
                        Book it
                      </button>
                      <button type="button" onClick={() => void decide(c.actionId, "cancel", refresh)} className="tap text-[0.9375rem] text-muted">
                        Not now
                      </button>
                    </div>
                  </>
                ) : (
                  <p className={cn("text-[0.9375rem]", c.status === "done" ? "font-medium text-text" : "text-text-2")} data-testid="week-booked">
                    {c.status === "working" ? "Booking…" : c.result}
                  </p>
                )}
                {c.status === "pending" && c.result && <p className="mt-1 text-sm text-danger">{c.result}</p>}
              </div>
            ) : (
              <div key={c.actionId} className="mt-2 rounded-xl bg-surface-2 px-3 py-2">
                <p className="text-sm whitespace-pre-line">{c.summary}</p>
                {c.status === "pending" ? (
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => void decide(c.actionId, "confirm", refresh)} className="lf-sb lf-sb-sun lf-sb-sm">
                      Confirm
                    </button>
                    <button type="button" onClick={() => void decide(c.actionId, "cancel", refresh)} className="lf-sb lf-sb-app lf-sb-sm">
                      Cancel
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-text-2">{c.status === "working" ? "Working…" : c.result}</p>
                )}
                {c.status === "pending" && c.result && <p className="mt-1 text-sm text-danger">{c.result}</p>}
              </div>
            ),
          )}
          {reply.askAi && (
            <div className="mt-2">
              <p className="text-sm text-text-2">
                To answer, {name} sends your message and the parts of your data it needs (like tasks, classes, transactions or health summaries) to OpenAI, our
                AI provider. They don&apos;t use it to train their models. You can turn this off anytime in Settings.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await setAiConsentAction(true);
                  await askOnToday(reply.question, refresh);
                }}
                className="lf-sb lf-sb-sun lf-sb-sm mt-2"
              >
                Allow and send
              </button>
            </div>
          )}
          {reply.error && (
            <p role="alert" className="mt-1.5 text-sm text-danger [overflow-wrap:anywhere]">
              {reply.error}
            </p>
          )}
        </div>
        {(offer || undoable.length > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {offer &&
              OFFER_REPLIES.map((o) => (
                <button
                  key={o}
                  type="button"
                  disabled={busy}
                  onClick={() => (o === "Do it" ? void askOnToday(o, refresh) : patch((r) => void (r.settled = true)))}
                  className={o === "Do it" ? "lf-sb lf-sb-sun lf-sb-sm" : "lf-sb lf-sb-app lf-sb-sm"}
                >
                  {o}
                </button>
              ))}
            {undoable.length > 0 && (
              <button
                type="button"
                onClick={() => void undoLast(undoable, refresh)}
                className={week ? "tap inline-flex items-center gap-1.5 text-[0.9375rem] font-medium text-accent" : "lf-sb lf-sb-app lf-sb-sm"}
              >
                <PixelIcon name="undo" className="h-4 w-4" /> Undo
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** A cloud (or the skyling's note) puts its words in the chat bar under it, ready to send (day-plan.tsx AskBar). */
export const FILL_BAR = "lf:fill-bar";
const fillBar = (ask: string) => window.dispatchEvent(new CustomEvent(FILL_BAR, { detail: ask }));

/**
 * The middle of a phone's Today, between the sky and the chat bar (owner, 2026-11-10: "the chat at the bottom and the
 * extras with the clouds etc in the middle filling up the middle smoothly"): the skyling's one note and the idea clouds,
 * or, once you've asked something, the answer in their place. It keeps one height (day-clock.css .dc-middle), so the sky
 * never jumps. The one chat that keeps going starts from `conversationId`.
 */
export function TodayMiddle({
  name,
  note,
  planWeek = false,
  brief,
  work,
  children,
}: {
  name: string;
  /** This morning's brief in one line, until noon (services/next-up.ts). */
  brief?: string | null;
  /** The day's shift, or "No work today" on a usual work day (services/next-up.ts `workTodayLine`). */
  work?: string | null;
  /** The skyling's one note: a link, a question it sends, or words it puts in the bar. */
  note: { text: string; href?: string; prompt?: string; fill?: string; attention?: boolean; label?: string } | null;
  /** "Plan my week →" under the note (Sundays, services/planner/week.ts `planWeekToday`). */
  planWeek?: boolean;
  /** Something that must come first (the birthday question). */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { reply } = useTodayChat();
  // the chat this visit is in, read from the cookie (lib/chat-session.ts): a new visit starts without one
  const { tz, skyling } = useShell();
  // the bar carries on the app's chat; a new window joins the open chat or starts fresh (lib/chat-session.ts)
  useEffect(() => {
    let alive = true;
    const fresh = takeNewVisit();
    void (async () => {
      if (fresh) await joinNewVisit();
      if (!alive) return;
      settleNewVisit();
      set({ conversationId: currentChat(tz) });
    })();
    return () => {
      alive = false;
    };
  }, [tz]);
  const refresh = () => router.refresh();
  if (reply) return <TodayReplyCard name={name} refresh={refresh} fill />;
  if (children) return <div className="h-full overflow-y-auto">{children}</div>;
  const action = note ? (note.href || note.prompt ? (note.label ?? "Show me") : null) : null;
  const act = () => {
    if (!note) return;
    if (note.href) showStop(note.href) || router.push(note.href);
    else if (note.prompt) void askOnToday(note.prompt, refresh);
    else fillBar(note.fill ?? note.text);
  };
  return (
    // the skyling's own words at the bar (owner's yes, 2026-12-06, picture 9a): its picture, one line, a quieter line, one
    // quiet action. Sits at the bar's top edge; from the top and scrolling when it doesn't fit, so nothing is cut
    <div className="flex h-full flex-col items-stretch justify-end-safe gap-2 overflow-y-auto overscroll-contain px-4 py-1">
      {note && (
        <section
          aria-label={note.attention ? "Heads up" : "From your skyling"}
          className="flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1"
          data-today-note
        >
          <div className="flex min-w-[11rem] flex-1 items-center gap-3">
            <SkylingSprite companion={skyling} className="h-11 w-11 shrink-0" />
            <div className="min-w-0 flex-1 text-left">
              <span data-testid="ask-skyling" className="block text-[0.6875rem] font-bold tracking-[0.14em] text-sun-ink uppercase">
                {name}
              </span>
              <button
                type="button"
                data-testid="assistant-line"
                onClick={act}
                className="line-clamp-3 min-h-11 w-full text-left text-[0.9375rem] leading-snug font-medium text-text"
              >
                {note.text}
              </button>
              {work && (
                <p className="text-sm leading-snug text-muted" data-testid="work-today">
                  {work}
                </p>
              )}
              {brief && (
                <p className="text-sm leading-snug text-muted" data-testid="morning-brief">
                  <span className="font-medium">Morning brief:</span> {brief}
                </p>
              )}
            </div>
          </div>
          {action && (
            <button type="button" onClick={act} className="lf-sb lf-sb-app lf-sb-sm shrink-0">
              {action}
            </button>
          )}
        </section>
      )}
      {planWeek && <PlanWeekLink />}
      {!note && work && (
        <p className="shrink-0 text-center text-sm font-medium text-text-2" data-testid="work-today">
          {work}
        </p>
      )}
      {!note && brief && (
        <p className="shrink-0 text-center text-sm text-text-2" data-testid="morning-brief">
          <span className="font-medium">Morning brief:</span> {brief}
        </p>
      )}
    </div>
  );
}
