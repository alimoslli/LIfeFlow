"use client";
import { PLAN_WEEK_ASK } from "@/lib/plan-week";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { isNarration } from "@/lib/narration";
import Link from "next/link";
import { NotifyAsk } from "./notify-ask";
import { ASK_EVENT, takeHandoff, type AskDetail } from "@/lib/ask-handoff";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { useAppBusy } from "@/lib/app-busy";
import { Plug, Brain, CircleAlert, ImageIcon, Loader2, Square } from "lucide-react";
import { useAutoGrow } from "@/components/ui/auto-grow";
import { adoptPageChat, chatChangedAt, currentChat, joinNewVisit, onChatChanged, rememberChat, settleNewVisit, takeNewVisit } from "@/lib/chat-session";
import { SkyHome, homeHeight } from "@/components/skylings/sky-home";
import type { SkyCounts } from "@/lib/sky-home";
import { rateRunAction } from "@/app/(app)/jarvis/actions";
import { RATING_REASONS, RATING_REASON_LABELS, type RatingReason } from "@/lib/answer-rating";
import { cn } from "@/lib/utils";
import { appHref, isAppPath, viewAtName } from "@/lib/app-routes";
import { jsonOf, PlainError, serverWords } from "@/lib/plain-error";
import { nameAtStart } from "@/lib/assistant";
import { SkylingSprite } from "@/components/skylings/sprite";
import { IdeaClouds } from "@/components/skylings/idea-clouds";
import { skylingDoes, skylingDoing } from "@/components/skylings/activity";
import { cloudStyle } from "@/components/skylings/cloud-tile";
import type { IdeaCloud } from "@/lib/idea-clouds";
import { CLOUD, PixelArt, SkyWindow } from "@/components/skylings/sky-window";
import { cheerSkylings } from "@/components/skylings/night";
import { JarvisStatus, statusWord } from "./status";
import { useShell } from "../shell/app-shell";
import { AiConsentCard } from "./ai-consent-card";
import { Markdown } from "./markdown";
import { LiveVoice, VoiceButton } from "./voice-call";
import { IDLE_END_NOTE } from "@/lib/voice-responses";
import { ScreenLookButton } from "@/components/screen/look-sheet";
import { defaultFollowUps, FOLLOW_UPS, OFFER_REPLIES, offersToAct, UNDOABLE_TOOLS } from "./suggestions";
import { undoChatToolsAction } from "@/app/(app)/jarvis/actions";
import { toast } from "@/components/ui/toaster";
import type { JarvisAvailability, JarvisModule, UiAttachment, UiMemorySuggestion, UiMessage, UiTool } from "./types";
import { PLACES } from "@/lib/places";

type ServerEvent =
  | { type: "conversation"; id: string; title: string }
  | { type: "text"; delta: string }
  | { type: "tool_start"; callId: string; name: string; label: string }
  | { type: "tool_end"; callId: string; name: string; ok: boolean; summary: string; viewAt?: string; sources?: { title: string; url: string }[] }
  | { type: "confirmation"; actionId: string; callId: string; toolName: string; summary: string }
  | { type: "memory_proposal"; callId: string; memoryId: string; content: string; replaces?: string }
  | { type: "already"; state: "running" | "finished" }
  | { type: "done"; messageId: string | null; runId?: string | null }
  | { type: "error"; message: string };

const CONNECTION_DROPPED = "The connection dropped. Getting your answer…";
const ANSWER_LOST = "Your message was saved, but the answer didn't come through.";
const MESSAGE_LOST = "Your message didn't go through.";
const POLL_MS = 2000;
/** Longer than the server lets a turn run, so an answer that is still being worked on is waited for. */
const RECOVER_MS = 330_000;
/** If the message never reached the server, there is no point waiting the full time. */
const UNSAVED_MS = 20_000;

type Attempt = { id: string; text: string; attachments: (UiAttachment & { uploading?: boolean; error?: string })[] };

/** A fresh uuid, also where crypto.randomUUID isn't offered (plain http on a local network). */
const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

const ACCEPT =
  "application/pdf,.pdf,image/png,image/jpeg,image/webp,image/gif,text/plain,text/csv,text/markdown,application/json,.md,.csv,.txt,.docx,.pptx," +
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation";

// one empty list for every render without messages, so a new page (not a re-render) is what changes the reference
const NO_MESSAGES: UiMessage[] = [];

export function JarvisChat({
  conversationId: initialId,
  initialMessages = NO_MESSAGES,
  module,
  availability,
  compact,
  initialPrompt,
  autoSend,
  onConversation,
  connect,
  ideas,
  startVoice,
  home,
  pageVersion,
  askWhy,
  planWeek,
}: {
  /** A thumbs-down asks one tap more, why (the server's setting; off until the owner has seen it). */
  askWhy?: boolean;
  conversationId?: string | null;
  initialMessages?: UiMessage[];
  module: JarvisModule;
  availability: JarvisAvailability;
  compact?: boolean;
  initialPrompt?: string;
  /** Send `initialPrompt` immediately on open (used by one-tap actions). */
  autoSend?: boolean;
  onConversation?: (id: string, title: string) => void;
  /** Not connected yet; shown as one "connect me to do more" card on the empty screen. */
  connect?: string[];
  /** Open with the voice bar already on. */
  startVoice?: boolean;
  /** Idea clouds for the empty chat, in place of the starter cards (owner, 2026-11-10; lib/idea-clouds). */
  ideas?: IdeaCloud[];
  /** The skyling's cloud in its window (the skyling's own page), with its stars and suns. */
  home?: SkyCounts;
  /** "Plan my week →" under the clouds of the empty chat (owner's yes on the picture, 2026-12-03). */
  planWeek?: boolean;
  /** The id of the server render this chat was given (the page's, page.tsx): a new render is the only answer to a resync. */
  pageVersion?: string;
}) {
  const router = useRouter();
  const { assistantName, aiConsent, tz, skyling } = useShell();
  const canSend = availability.available && aiConsent;
  const [conversationId, setConversationId] = useState(initialId ?? null);
  const [messages, setMessages] = useState<UiMessage[]>(initialMessages);
  const [input, setInput] = useState(initialPrompt ?? "");
  const [busy, setBusy] = useState(false);
  // set once the visit's chat is settled (below), so a question sent on mount is sent into the right chat
  const [settled, setSettled] = useState(false);
  // A reply that changed data refreshes the page. In a new conversation that refresh also moves to /jarvis/<id>, and the
  // page keys this chat by conversation, so it is rebuilt when the refresh lands. Until then nothing can be typed or
  // sent here, or it would be wiped with the old chat.
  const [refreshing, startRefresh] = useTransition();
  // The skyling's chat in this window is the app's chat, which the browser keeps (lib/chat-session.ts). A new window joins the
  // open chat or starts fresh, and its chat stays hidden until that's decided, so an old chat never shows. A deep link (?c=)
  // opens its chat, and the address drops it once it's open.
  // A refresh this window asks for renders the page again. That page is the server's view of the browser's chat, and this
  // window adopts it (the effect below) unless the browser's chat changed after the refresh was asked for.
  const resyncing = useRef<{ asked: number; from: string | undefined } | null>(null);
  const resync = useCallback(() => {
    resyncing.current = { asked: Date.now(), from: pageVersion };
    startRefresh(() => router.refresh());
  }, [router, pageVersion]);
  useEffect(() => {
    let alive = true;
    const fresh = takeNewVisit();
    const deepLink = new URLSearchParams(window.location.search).get("c");
    void (async () => {
      const joinedOpen = fresh ? await joinNewVisit() : true;
      if (!alive) return;
      const linked = !!(deepLink && initialId);
      if (linked) {
        rememberChat(initialId);
        if (!compact) window.history.replaceState(null, "", "/jarvis");
      }
      const blank = fresh && !joinedOpen && !linked;
      if (blank) {
        setConversationId(null);
        setMessages([]);
      }
      settleNewVisit();
      if (!blank && currentChat(tz) !== (initialId ?? null)) {
        resync();
        return;
      }
      setSettled(true);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId]);
  // A page rendered again for a refresh this window asked for is the server's view of the browser's chat, and this window
  // adopts it, unless the browser's chat changed after the refresh was asked for (a newer refresh is on its way). Only a new
  // server render counts (its version): the router can commit the page it already had again, and adopting that copy would take
  // the chat it was rendered with, which is how a chat was let go on going back to the skyling page.
  useEffect(() => {
    const want = resyncing.current;
    if (!want || want.from === pageVersion) return;
    resyncing.current = null;
    if (chatChangedAt() <= want.asked) adoptPageChat(initialId ?? null, tz);
    setSettled(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageVersion]);
  // another window changed the app's chat: this window renders it again, after a reply in flight
  const busyRef = useRef(false);
  const laterRefresh = useRef(false);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  useEffect(
    () =>
      onChatChanged(() => {
        if (busyRef.current) laterRefresh.current = true;
        else resync();
      }),
    [resync],
  );
  // the skyling thinks while it works on your answer (owner, 2026-11-11)
  useEffect(() => {
    if (busy) skylingDoes("think");
    else if (skylingDoing() === "think") skylingDoes(null);
  }, [busy]);
  const [pending, setPending] = useState<(UiAttachment & { uploading?: boolean; error?: string })[]>([]);
  const [lastTool, setLastTool] = useState<string | null>(null);
  // a reply streaming or a file attached but not sent: an app update waits (components/pwa/app-updater.tsx)
  useAppBusy(busy || pending.length > 0);
  const [talking, setTalking] = useState(!!startVoice && canSend);
  const abortRef = useRef<AbortController | null>(null);
  const attemptRef = useRef<Attempt | null>(null);
  const turnConvRef = useRef<string | null>(null);
  const stoppedRef = useRef(false);
  const takeoverRef = useRef(false);
  const aliveRef = useRef(true);
  const pokeRef = useRef<(() => void) | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // grows with a long message up to six lines, then scrolls inside (owner, 2026-11-11), on an iPhone too
  useAutoGrow(inputRef, input);
  // the cloud lives on the skyling's own page, not in a compact chat
  const cloudHome = home && !compact ? home : null;
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && messages.length) el.scrollTo({ top: el.scrollHeight, behavior: messages.length > 2 ? "smooth" : "auto" });
  }, [messages]);

  // Desktop only: on phones focusing opens the keyboard (and hides the tab bar) before the user asks.
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) inputRef.current?.focus();
  }, []);

  // Coming back to the page (unlocking the phone, switching back to the app) is when a dropped answer is looked for at once.
  useEffect(() => {
    aliveRef.current = true;
    const wake = () => {
      if (document.visibilityState !== "hidden") pokeRef.current?.();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("online", wake);
    return () => {
      aliveRef.current = false;
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("online", wake);
    };
  }, []);

  const autoSent = useRef(false);
  useEffect(() => {
    if (!settled || autoSent.current) return;
    autoSent.current = true;
    // a question a button in the app handed over (lib/ask-handoff): sent when it said so, otherwise typed in the box
    const handed = takeHandoff();
    if (handed) {
      if (handed.send && availability.available) void send(handed.prompt);
      else setInput(handed.prompt);
      return;
    }
    // a link's ?ask= only fills the box (initialPrompt); autoSend is for callers inside the app
    if (autoSend && initialPrompt && availability.available) void send(initialPrompt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  // a question from elsewhere on this page (an idea, a heads-up) goes into this chat: typed in the box, or sent
  const sendRef = useRef(send);
  // a reply still coming, or a file waiting in the box: a question from elsewhere waits in the box instead of being sent
  // (sending then would drop it, or send the file along with it)
  const occupied = useRef(false);
  useEffect(() => {
    sendRef.current = send;
    occupied.current = busy || pending.length > 0;
  });
  useEffect(() => {
    const onAsk = (e: Event) => {
      const { prompt, send: now } = (e as CustomEvent<AskDetail>).detail ?? {};
      if (prompt && now && availability.available && !occupied.current) void sendRef.current(prompt);
      else if (prompt) setInput(prompt);
      inputRef.current?.focus();
    };
    window.addEventListener(ASK_EVENT, onAsk);
    return () => window.removeEventListener(ASK_EVENT, onAsk);
  }, [availability.available]);

  const updateAssistant = useCallback((fn: (m: Extract<UiMessage, { role: "assistant" }>) => void) => {
    setMessages((prev) => {
      const next = [...prev];
      const i = next.length - 1;
      if (i < 0 || next[i].role !== "assistant") return prev;
      const copy = { ...(next[i] as Extract<UiMessage, { role: "assistant" }>) };
      copy.tools = [...copy.tools];
      copy.confirmations = [...copy.confirmations];
      copy.memories = [...copy.memories];
      fn(copy);
      next[i] = copy;
      return next;
    });
  }, []);

  /** Where one send stands on the server, by the id the app made for it, with the saved conversation. */
  async function snapshotOf(id: string) {
    const res = await fetch(`/api/jarvis/chat/messages?clientMessageId=${id}`, { cache: "no-store" });
    if (!res.ok) return null;
    return jsonOf<{ state: "unknown" | "running" | "finished" | "stalled"; conversationId: string | null; title: string; messages: UiMessage[] }>(res);
  }

  /**
   * Keep or Not now on a memory suggestion, as tapped here: the saved conversation can arrive before the server has
   * stored the choice, so the tap is laid over it until the server says the same (a person saw Keep come back).
   */
  const memoryChoices = useRef(new Map<string, "saved" | "dismissed">());
  const withChoices = (list: UiMessage[]) =>
    memoryChoices.current.size === 0
      ? list
      : list.map((m) =>
          m.role === "assistant" && m.memories.some((x) => memoryChoices.current.has(x.memoryId) && x.status === "proposed")
            ? {
                ...m,
                memories: m.memories.map((x) =>
                  x.status === "proposed" && memoryChoices.current.has(x.memoryId) ? { ...x, status: memoryChoices.current.get(x.memoryId)! } : x,
                ),
              }
            : m,
        );

  /** Shows the saved conversation (the truth on the server) and refreshes the page's data if the turn changed anything. */
  function adoptSaved(snap: { conversationId: string | null; title: string; messages: UiMessage[] }) {
    setMessages(withChoices(snap.messages));
    if (!conversationId && snap.conversationId) {
      setConversationId(snap.conversationId);
      if (aliveRef.current) rememberChat(snap.conversationId);
      onConversation?.(snap.conversationId, snap.title);
    }
    const last = snap.messages.at(-1);
    if (last?.role === "assistant" && last.tools.some((t) => t.status === "ok")) startRefresh(() => router.refresh());
  }

  /**
   * The connection dropped (a phone locking, the app in the background, a network blip). The server keeps the turn running
   * and saves it, so ask for the saved answer until it is there; coming back to the page asks at once.
   */
  async function recover(attempt: Attempt) {
    const notice = (n: { kind: "recovering" | "lost"; text: string } | undefined) => updateAssistant((a) => void ((a.notice = n), (a.error = undefined)));
    notice({ kind: "recovering", text: CONNECTION_DROPPED });
    const began = Date.now();
    let saved = false;
    while (!stoppedRef.current && aliveRef.current && Date.now() - began < RECOVER_MS) {
      try {
        const snap = await snapshotOf(attempt.id);
        if (snap) {
          saved = snap.state !== "unknown";
          if (snap.state === "finished") {
            adoptSaved(snap);
            return;
          }
          // Saved but the server stopped working on it: no point waiting.
          if (snap.state === "stalled") break;
        }
      } catch {
        /* offline for now; keep trying */
      }
      if (!saved && Date.now() - began > UNSAVED_MS) break;
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, POLL_MS);
        pokeRef.current = () => (clearTimeout(t), resolve());
      });
    }
    pokeRef.current = null;
    if (stoppedRef.current) return void updateAssistant((a) => void ((a.notice = undefined), (a.error = "Stopped.")));
    notice({ kind: "lost", text: saved ? ANSWER_LOST : MESSAGE_LOST });
  }

  function tryAgain() {
    const attempt = attemptRef.current;
    if (!attempt || busy || refreshing) return;
    // Drop the failed attempt's two bubbles. The same id goes to the server again, which never runs a send twice:
    // if it already has the answer you get that answer, if it is still working you wait for it.
    setMessages((m) => m.slice(0, -2));
    void send(attempt.text, attempt);
  }

  function stop() {
    stoppedRef.current = true;
    const conv = turnConvRef.current;
    if (conv)
      void fetch("/api/jarvis/chat/stop", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientMessageId: conv }),
      }).catch(() => undefined);
    abortRef.current?.abort();
    pokeRef.current?.();
  }

  async function send(text: string, again?: Attempt) {
    const message = text.trim();
    const ready = again ? again.attachments : pending.filter((p) => !p.uploading && !p.error);
    if ((!message && !ready.length) || busy || refreshing || !availability.available) return;
    // the message goes into the chat the browser says is the app's: a window that shows another one shows that one first, and
    // the message waits in the box until it does
    if (!again && currentChat(tz) !== (conversationId ?? null)) {
      setInput(text);
      resync();
      return;
    }
    setInput("");
    setPending([]);
    setBusy(true);
    setLastTool(null);
    stoppedRef.current = false;
    takeoverRef.current = false;
    // Every send has an id of its own: it finds the answer again after a drop, makes a retry safe and is what Stop points at.
    const id = again?.id ?? newId();
    const attempt: Attempt = { id, text: message, attachments: ready };
    attemptRef.current = attempt;
    turnConvRef.current = id;
    const userMsg: UiMessage = { id: `u-${Date.now()}`, role: "user", text: message, attachments: ready };
    setMessages((m) => [...m, userMsg, { id: `a-${Date.now()}`, role: "assistant", text: "", tools: [], confirmations: [], memories: [], streaming: true }]);
    const controller = new AbortController();
    abortRef.current = controller;
    let mutated = false;
    let finished = false;
    let plain: string | null = null;
    // The chat this turn goes into is the chat this app is in: a page shown again from the browser's copy can be behind it.
    const target = currentChat(tz);
    // Coming back to a page whose stream went quiet: if the server already has the answer, take it and drop the dead stream.
    pokeRef.current = () => {
      void snapshotOf(id)
        .then((snap) => {
          if (snap?.state === "finished") {
            takeoverRef.current = true;
            controller.abort();
          }
        })
        .catch(() => undefined);
    };
    try {
      const res = await fetch("/api/jarvis/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversationId: target,
          clientMessageId: id,
          message,
          module,
          attachmentIds: ready.map((a) => a.id),
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        // Only messages the server wrote for people are shown; anything else is treated as a dropped connection.
        if (res.status === 401) plain = "Please sign in again to keep going.";
        else if ([402, 403, 429, 503].includes(res.status)) {
          const words = await serverWords(res, "");
          if (words) plain = words;
        }
        if (plain) throw new PlainError(plain);
        throw new Error("dropped");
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
          const ev = JSON.parse(line) as ServerEvent;
          switch (ev.type) {
            case "conversation":
              if (conversationId !== ev.id) {
                setConversationId(ev.id);
                // a chat left behind (New chat) must not take this visit or the address back
                if (aliveRef.current) {
                  rememberChat(ev.id);
                  onConversation?.(ev.id, ev.title);
                }
              }
              break;
            case "already":
              // The server had this send already (a retry): it fetches the saved answer instead of running again.
              break;
            case "text":
              updateAssistant((a) => {
                // words after a kept sentence start their own paragraph
                if (a.kept) {
                  a.text = `${a.text.trimEnd()}\n\n`;
                  a.kept = false;
                }
                a.text += ev.delta;
              });
              break;
            case "tool_start":
              setLastTool(ev.name);
              // Narration before a tool ("Let me check…") goes; a finished sentence stays (LF Marketing's filming, 2026-11-10:
              // "That's a promise…" vanished and "Thinking…" came back), the same as the saved conversation shows it.
              updateAssistant((a) => {
                if (isNarration(a.text)) a.text = "";
                else if (a.text.trim()) a.kept = true;
                a.tools.push({ callId: ev.callId, name: ev.name, label: ev.label, status: "running" });
              });
              break;
            case "tool_end":
              if (ev.ok) mutated = true;
              updateAssistant((a) => {
                const t = a.tools.findIndex((x) => x.callId === ev.callId);
                if (t >= 0) a.tools[t] = { ...a.tools[t], status: ev.ok ? "ok" : "error", summary: ev.summary, viewAt: ev.viewAt, sources: ev.sources };
              });
              break;
            case "confirmation":
              updateAssistant((a) => {
                a.tools = a.tools.filter((x) => x.callId !== ev.callId);
                a.confirmations.push({ actionId: ev.actionId, summary: ev.summary, status: "pending" });
              });
              break;
            case "memory_proposal":
              updateAssistant((a) => void a.memories.push({ memoryId: ev.memoryId, content: ev.content, replaces: ev.replaces, status: "proposed" }));
              break;
            case "error":
              updateAssistant((a) => void (a.error = ev.message));
              break;
            case "done":
              finished = true;
              updateAssistant((a) => void (a.runId = ev.runId ?? null));
              break;
          }
        }
      }
      // The stream ended without its last event: the answer may still be coming, so go and get it.
      if (!finished) await recover(attempt);
    } catch (e) {
      if (e instanceof PlainError) updateAssistant((a) => void (a.error = e.message));
      else if (stoppedRef.current) updateAssistant((a) => void (a.error = "Stopped."));
      else if (!finished || takeoverRef.current) await recover(attempt);
    } finally {
      pokeRef.current = null;
      updateAssistant((a) => void (a.streaming = false));
      setBusy(false);
      abortRef.current = null;
      // a window that New chat has left behind doesn't refresh the page the new chat is in
      if (aliveRef.current && (mutated || laterRefresh.current)) {
        // their skyling hops: something got done
        if (mutated) cheerSkylings();
        laterRefresh.current = false;
        resync();
      }
    }
  }

  async function decide(actionId: string, decision: "confirm" | "cancel") {
    setMessages((prev) =>
      prev.map((m) =>
        m.role === "assistant"
          ? { ...m, confirmations: m.confirmations.map((c) => (c.actionId === actionId ? { ...c, status: "pending", resultText: "Working…" } : c)) }
          : m,
      ),
    );
    type Outcome = { status?: "executed" | "cancelled" | "failed" | "expired" | "pending" | "running"; message?: string; error?: string };
    const post = await fetch(`/api/jarvis/actions/${actionId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision }),
    }).catch(() => null);
    let data: Outcome = (await jsonOf<Outcome>(post)) ?? {};
    const refusal = post && !post.ok ? await serverWords(post, "") : "";
    if (!post) {
      // The answer was lost on the way back, but the action may well have run: look at where it stands.
      for (let i = 0; i < 5 && !data.status; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const now = await fetch(`/api/jarvis/actions/${actionId}`, { cache: "no-store" }).catch(() => null);
        const seen = now?.ok ? await jsonOf<Outcome>(now) : null;
        if (seen?.status && seen.status !== "pending" && seen.status !== "running") data = seen;
        else if (seen?.status === "pending") {
          // It did not run: the buttons come back.
          setMessages((prev) =>
            prev.map((m) =>
              m.role === "assistant"
                ? { ...m, confirmations: m.confirmations.map((c) => (c.actionId === actionId ? { ...c, status: "pending", resultText: undefined } : c)) }
                : m,
            ),
          );
          return;
        }
      }
    }
    const fallback = data.status ? undefined : "Couldn't check whether that went through. Reload to see where it stands.";
    setMessages((prev) =>
      prev.map((m) =>
        m.role === "assistant"
          ? {
              ...m,
              confirmations: m.confirmations.map((c) =>
                c.actionId === actionId
                  ? {
                      ...c,
                      status: data.status === "pending" || data.status === "running" || !data.status ? "failed" : data.status,
                      resultText: refusal || (post?.ok ? data.message : undefined) || fallback || "That didn't go through. Try again.",
                    }
                  : c,
              ),
            }
          : m,
      ),
    );
    if (data.status === "executed") {
      cheerSkylings();
      startRefresh(() => router.refresh());
    }
  }

  async function decideMemory(memoryId: string, decision: "keep" | "dismiss") {
    const patch = (fn: (m: UiMemorySuggestion) => UiMemorySuggestion) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.role === "assistant" && m.memories.some((x) => x.memoryId === memoryId)
            ? { ...m, memories: m.memories.map((x) => (x.memoryId === memoryId ? fn(x) : x)) }
            : m,
        ),
      );
    memoryChoices.current.set(memoryId, decision === "keep" ? "saved" : "dismissed");
    patch((x) => ({ ...x, status: decision === "keep" ? "saved" : "dismissed", error: undefined })); // optimistic
    const res = await fetch(`/api/jarvis/memories/${memoryId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision }),
    }).catch(() => null);
    if (!res?.ok) {
      memoryChoices.current.delete(memoryId);
      const words = await serverWords(res, "Couldn't save your choice. Try again.");
      patch((x) => ({ ...x, status: "proposed", error: words }));
    }
  }

  async function upload(files: FileList | null) {
    if (!files) return;
    for (const file of Array.from(files).slice(0, 5)) {
      const tempId = `tmp-${file.name}-${Date.now()}`;
      setPending((p) => [...p, { id: tempId, filename: file.name, mimeType: file.type, uploading: true }]);
      const fd = new FormData();
      fd.append("file", file);
      try {
        const res = await fetch("/api/attachments", { method: "POST", body: fd });
        if (!res.ok) throw new PlainError(await serverWords(res, "Couldn't upload that file. Try again."));
        const data = await jsonOf<{ id: string; filename: string; mimeType: string }>(res);
        if (!data) throw new Error("bad reply");
        setPending((p) => p.map((x) => (x.id === tempId ? { id: data.id, filename: data.filename, mimeType: data.mimeType } : x)));
      } catch (e) {
        setPending((p) =>
          p.map((x) =>
            x.id === tempId
              ? {
                  ...x,
                  uploading: false,
                  error: e instanceof PlainError ? e.message : "Couldn't upload. Check your connection and try again.",
                }
              : x,
          ),
        );
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  const empty = messages.length === 0;
  const lastQuestion = [...messages].reverse().find((m) => m.role === "user");
  const lastAnswer = messages.at(-1);
  // an answer that ends by offering to do something gets "Do it" (one tap, item 8); a pending confirm has its own buttons
  const offer = lastAnswer?.role === "assistant" && !lastAnswer.confirmations.some((c) => c.status === "pending") && offersToAct(lastAnswer.text);
  // what the last answer created can be taken back in one tap (item 8)
  const undoable =
    !busy && !refreshing && lastAnswer?.role === "assistant"
      ? lastAnswer.tools.filter((t) => t.status === "ok" && (UNDOABLE_TOOLS as readonly string[]).includes(t.name)).map((t) => t.callId)
      : [];
  const [undoing, setUndoing] = useState(false);
  async function undoLast() {
    if (!conversationId || !undoable.length || undoing) return;
    setUndoing(true);
    const r = await undoChatToolsAction(conversationId, undoable).catch(() => null);
    setUndoing(false);
    if (!r?.ok) return void toast(r?.error ?? "Couldn't undo that. Try again.", { tone: "danger" });
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "assistant", text: r.message ?? "Took that back.", tools: [], confirmations: [], memories: [] }]);
    startRefresh(() => router.refresh());
  }
  const followUps: readonly string[] | undefined =
    busy || refreshing || empty || lastAnswer?.role !== "assistant"
      ? undefined
      : offer
        ? OFFER_REPLIES
        : ((lastTool ? FOLLOW_UPS[lastTool] : undefined) ?? defaultFollowUps(module, lastQuestion?.text));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} data-chat-scroll className={cn("min-h-0 flex-1 overflow-y-auto", compact ? "px-4" : "px-4 sm:px-8")} aria-live="polite">
        <div className={cn("mx-auto flex w-full flex-col gap-5 py-6", !compact && "max-w-3xl")}>
          {!availability.available && (
            <div className="flex gap-3 rounded-2xl bg-warning-soft p-4 text-sm text-warning">
              <PixelIcon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">{nameAtStart(assistantName)} isn&apos;t available right now.</p>
                <p className="mt-1 opacity-90">Everything else in Skylings works as usual.</p>
              </div>
            </div>
          )}
          {/* the skyling's page (owner, 2026-11-10: "where did the main page for the assistant go with the design and
              catchphrase"): its window and catchphrase head the one chat that keeps going, always */}
          {
            <div className="animate-rise flex flex-col items-center text-center">
              {/* their skyling in its corner of the real sky, saying the catchphrase with its name beside it (owner, 2026-11-10:
                  "Let's clear your sky."; never put into the prompt as a script). Tap it and it hops. */}
              <SkyWindow
                tz={tz}
                className={cn("w-full rounded-[2rem] text-left", cloudHome ? "h-(--home-p) sm:h-(--home)" : compact ? "h-36" : "h-44 sm:h-52")}
                style={cloudHome ? ({ "--home": `${homeHeight(cloudHome)}px`, "--home-p": `${homeHeight(cloudHome, true)}px` } as CSSProperties) : undefined}
              >
                {cloudHome ? (
                  // its cloud, with what its stars and suns unlocked (owner, 2026-11-11: the cloud is the skyling's own)
                  <SkyHome counts={cloudHome} skyling={skyling} name={assistantName} />
                ) : (
                  <div className="absolute bottom-0 left-[4%] flex flex-col items-center sm:left-[10%]">
                    <SkylingSprite
                      companion={skyling}
                      className={cn("relative z-10 -mb-2 cursor-pointer", compact ? "h-16 w-16" : "h-20 w-20 sm:h-24 sm:w-24")}
                    />
                    <PixelArt art={CLOUD} className={cn("-mb-1", compact ? "w-24" : "w-28 sm:w-40")} />
                  </div>
                )}
                <div
                  className={cn(
                    // on a phone the words sit under the window instead (owner, 2026-11-18: in the window they covered the
                    // cloud's button and the skyling's things)
                    "lf-speech absolute z-20 px-3.5 py-3 max-sm:hidden sm:px-5 sm:py-4",
                    cloudHome
                      ? // on a phone above the cloud at the top right; wider, beside it (the cloud keeps the left 23 rem)
                        "top-3 right-3 left-[38%] sm:top-1/2 sm:right-[6%] sm:left-[24rem] sm:-translate-y-1/2"
                      : "top-1/2 right-4 left-[38%] -translate-y-[38%] sm:right-[8%] sm:left-[40%]",
                  )}
                >
                  {/* sun ink on the bubble, which is white in both themes (dawn-3 was 2.2:1, too faint for 11 px) */}
                  <p className="text-[0.6875rem] font-semibold tracking-[0.14em] text-[#b45309] uppercase">{assistantName}</p>
                  <h2
                    className={cn(
                      "mt-0.5 font-display leading-[1.1] font-medium tracking-tight",
                      compact ? "text-[1.25rem]" : "text-[1.4375rem] sm:text-[2rem]",
                    )}
                  >
                    Let&apos;s clear your sky.
                  </h2>
                </div>
              </SkyWindow>
              <div className="mt-4 sm:hidden">
                <p className="text-[0.6875rem] font-semibold tracking-[0.14em] text-accent uppercase">{assistantName}</p>
                <h2 className="mt-0.5 font-display text-[1.5rem] leading-[1.1] font-medium tracking-tight">Let&apos;s clear your sky.</h2>
              </div>
              {!empty ? null : !aiConsent ? (
                <AiConsentCard name={assistantName} />
              ) : ideas?.length ? (
                // the skyling's speech bubble and these clouds are the whole surface: a tap fills the box, never sends
                <IdeaClouds
                  clouds={ideas}
                  show={3}
                  onPick={(ask) => {
                    setInput(ask);
                    inputRef.current?.focus();
                  }}
                  // a third cloud only when the screen is tall enough to show it whole above the message box (a
                  // phone in a browser cut it in half; owner, 2026-11-10: nothing lies over anything)
                  className="mt-5"
                />
              ) : null}
              {/* one line of words, no box (owner, 2026-12-03: "i hate boxes"); it asks, and the plan comes back in the chat */}
              {empty && aiConsent && planWeek && (
                <button
                  type="button"
                  data-testid="plan-week"
                  disabled={busy || !canSend}
                  onClick={() => void send(PLAN_WEEK_ASK)}
                  className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-medium text-accent"
                >
                  Plan my week <PixelIcon name="arrow" className="h-4 w-4" aria-hidden />
                </button>
              )}
              {empty && aiConsent && connect && connect.length > 0 && (
                <Link
                  href="/settings/integrations"
                  className="lf-hop mt-3 flex w-full items-center gap-3 rounded-[1.25rem] bg-surface-2/70 px-4 py-3 text-left hover:bg-surface-2"
                >
                  <span className="lf-chip-night h-8 w-8 shrink-0 rounded-[0.625rem]">
                    <Plug className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-[0.875rem] leading-snug text-text-2">
                    <span className="font-medium text-text">Connect me to do more.</span> Add {listOf(connect)} so I can plan around your real life.
                  </span>
                </Link>
              )}
            </div>
          }
          <div data-chat-log className="flex flex-col gap-5">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <UserBubble key={m.id} m={m} />
              ) : (
                <AssistantBubble
                  key={m.id}
                  m={m}
                  last={i === messages.length - 1}
                  onDecide={decide}
                  onMemory={decideMemory}
                  onRetry={tryAgain}
                  askWhy={askWhy}
                />
              ),
            )}
            {!aiConsent && !empty && <AiConsentCard name={assistantName} />}
            {followUps && aiConsent && (
              <div className="flex flex-wrap gap-2">
                {undoable.length > 0 && conversationId && (
                  <button
                    onClick={undoLast}
                    disabled={undoing}
                    className="lf-hop inline-flex min-h-11 items-center gap-1.5 rounded-[0.9375rem] bg-surface px-4 py-2 text-[0.875rem] font-medium text-text-2 shadow-soft ring-1 ring-border/60 hover:text-text disabled:opacity-60"
                  >
                    <PixelIcon name="undo" className="h-4 w-4" /> Undo
                  </button>
                )}
                {followUps.map((f, i) =>
                  offer ? (
                    <button key={f} onClick={() => send(f)} className={cn("lf-sb lf-sb-sm", f === OFFER_REPLIES[0] ? "lf-sb-sun" : "lf-sb-app")}>
                      {f}
                    </button>
                  ) : (
                    // what to say next, as the skyling's clouds (owner, 2026-11-10: clouds instead of suggestion boxes)
                    <span key={f} className="lf-idea" style={{ "--i": i } as CSSProperties}>
                      <button type="button" onClick={() => send(f)} className="lf-idea-cloud">
                        <span className="lf-idea-body" style={cloudStyle(i) as CSSProperties}>
                          <b>{f}</b>
                        </span>
                      </button>
                    </span>
                  ),
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className={cn("bg-gradient-to-t from-bg via-bg to-bg/0 pt-4 pb-3 md:bg-none", compact ? "px-4" : "px-4 sm:px-8")}>
        <div className={cn("mx-auto", !compact && "max-w-3xl")}>
          {pending.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {pending.map((p) => (
                <span
                  key={p.id}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs shadow-soft",
                    p.error ? "bg-danger-soft text-danger" : "bg-surface text-text-2",
                  )}
                >
                  {p.uploading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : p.mimeType.startsWith("image/") ? (
                    <ImageIcon className="h-4 w-4" />
                  ) : (
                    <PixelIcon name="note" className="h-4 w-4" />
                  )}
                  <span className="max-w-40 truncate">{p.filename}</span>
                  {p.error && <span>· {p.error}</span>}
                  <button onClick={() => setPending((x) => x.filter((y) => y.id !== p.id))} aria-label={`Remove ${p.filename}`}>
                    <PixelIcon name="close" className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {talking ? (
            <LiveVoice
              module={module}
              assistantName={assistantName}
              conversationId={conversationId}
              onConversation={(id) => {
                if (conversationId) return;
                setConversationId(id);
                if (aliveRef.current) rememberChat(id);
                onConversation?.(id, `Talking with ${assistantName}`);
              }}
              onLine={(role, text) =>
                setMessages((m) => [
                  ...m,
                  role === "user"
                    ? { id: `v-${Date.now()}`, role: "user", text, attachments: [] }
                    : { id: `v-${Date.now()}`, role: "assistant", text, tools: [], confirmations: [], memories: [] },
                ])
              }
              onTool={() => undefined}
              onConfirmation={(actionId, summary) =>
                setMessages((m) => [
                  ...m,
                  { id: `c-${actionId}`, role: "assistant", text: "", tools: [], confirmations: [{ actionId, summary, status: "pending" }], memories: [] },
                ])
              }
              onIdle={() =>
                setMessages((m) => [...m, { id: `i-${Date.now()}`, role: "assistant", text: IDLE_END_NOTE, tools: [], confirmations: [], memories: [] }])
              }
              onEnd={(error) => {
                setTalking(false);
                if (error)
                  setMessages((m) => [...m, { id: `e-${Date.now()}`, role: "assistant", text: "", tools: [], confirmations: [], memories: [], error }]);
              }}
            />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="lf-composer flex items-end gap-1 rounded-[1.5rem] bg-surface p-2 shadow-lift ring-1 ring-border/70 transition-shadow focus-within:ring-2 focus-within:ring-dawn-2/60"
            >
              <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => upload(e.target.files)} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
                aria-label="Attach a file or screenshot"
                title="Attach a photo, PDF, Word or PowerPoint file"
                disabled={!canSend}
              >
                <PixelIcon name="upload" className="h-4 w-4" />
              </button>
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                onPaste={(e) => {
                  if (e.clipboardData.files.length) {
                    e.preventDefault();
                    upload(e.clipboardData.files);
                  }
                }}
                rows={1}
                placeholder={
                  !availability.available
                    ? `${nameAtStart(assistantName)} isn't available right now`
                    : aiConsent
                      ? `Message ${assistantName}…`
                      : `Allow ${assistantName} to start`
                }
                disabled={!canSend}
                readOnly={refreshing}
                aria-busy={refreshing || undefined}
                aria-label={`Message ${assistantName}`}
                className="max-h-[9.75rem] min-h-11 flex-1 resize-none bg-transparent px-1.5 py-2.5 text-[1rem] leading-6 placeholder:text-muted"
              />
              {/* Before Allow (or when the skyling isn't available) these two could only be greyed out, and at Extra large text they
                  squeezed the placeholder onto three lines; they come with the permission. */}
              <span className={canSend ? "contents" : "hidden"}>
                {!busy && <ScreenLookButton disabled={!canSend || refreshing} />}
                {!busy && <VoiceButton assistantName={assistantName} disabled={!canSend || refreshing} onStart={() => setTalking(true)} />}
              </span>
              {busy ? (
                <button type="button" onClick={stop} className="lf-chip-night h-11 w-11 shrink-0 rounded-[0.875rem]" aria-label="Stop">
                  <Square className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend || refreshing || (!input.trim() && !pending.some((p) => !p.uploading && !p.error))}
                  className="lf-send flex h-11 w-11 shrink-0 items-center justify-center rounded-[0.875rem]"
                  aria-label="Send"
                >
                  <PixelIcon name="send" className="h-[18px] w-[18px]" />
                </button>
              )}
            </form>
          )}
          <p className="lf-chat-note mt-2 text-center text-[0.6875rem] text-muted">
            {nameAtStart(assistantName)} tells you everything it changes. Deletions always ask first.
          </p>
        </div>
      </div>
    </div>
  );
}

function UserBubble({ m }: { m: Extract<UiMessage, { role: "user" }> }) {
  return (
    <div className="animate-fade-in flex justify-end">
      <div dir="auto" className="lf-bubble-me max-w-[85%] rounded-[1.375rem] rounded-br-[0.375rem] px-4 py-3 text-[1rem] leading-relaxed whitespace-pre-wrap">
        {m.text}
        {m.attachments.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {m.attachments.map((a) => (
              <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-white/60 px-2 py-0.5 text-xs">
                {a.mimeType.startsWith("image/") ? <ImageIcon className="h-4 w-4" /> : <PixelIcon name="note" className="h-4 w-4" />}
                {a.filename}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AssistantBubble({
  m,
  last,
  onDecide,
  onMemory,
  onRetry,
  askWhy,
}: {
  askWhy?: boolean;
  m: Extract<UiMessage, { role: "assistant" }>;
  /** The newest reply's skyling stays awake (blinks, hops when something gets done); older ones are still pictures. */
  last?: boolean;
  onRetry: () => void;
  onDecide: (id: string, d: "confirm" | "cancel") => void;
  onMemory: (memoryId: string, d: "keep" | "dismiss") => void;
}) {
  const { skyling } = useShell();
  const working = m.streaming && !m.text;
  const runningTool = [...m.tools].reverse().find((t) => t.status === "running")?.name;
  return (
    <div className="animate-fade-in flex gap-3">
      {/* their skyling, walking while it works */}
      <span className="lf-chip-night mt-0.5 h-9 w-9 shrink-0 overflow-hidden rounded-[0.75rem]">
        <SkylingSprite companion={skyling} busy={!!m.streaming} still={!m.streaming && !last} className="h-8 w-8 translate-y-[3px]" />
      </span>
      <div className="min-w-0 flex-1 space-y-2.5">
        {working && <JarvisStatus word={statusWord(runningTool)} />}
        {m.text && <Markdown text={m.text} />}
        <SourceList tools={m.tools} />
        <OpenLinks tools={m.tools} />
        {/* the first promise or reminder: a calm ask to get the check-in as a notification (at most twice, per device) */}
        {last &&
          !m.streaming &&
          m.tools.some((t) => t.status === "ok" && (t.name === "make_promise" || (t.name === "create_tasks" && t.summary?.includes("reminder on")))) && (
            <NotifyAsk title="Want the check-in as a notification?" line="One line on your phone at the time we said, so you see it. Quiet at night." />
          )}
        {m.notice && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-text-2" role="status">
            {m.notice.kind === "recovering" && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
            <span className="min-w-0 flex-1">{m.notice.text}</span>
            {m.notice.kind === "lost" && (
              <button type="button" onClick={onRetry} className="lf-sb lf-sb-sun lf-sb-sm">
                Try again
              </button>
            )}
          </div>
        )}
        {!m.streaming && m.runId && m.text && <RateAnswer runId={m.runId} initial={m.rating ?? null} askWhy={askWhy} />}
        {m.confirmations.map((c) => (
          <div key={c.actionId} className="rounded-2xl bg-surface p-4 shadow-soft">
            <p className="text-[0.9375rem] font-medium">{c.summary.split("\n")[0]}</p>
            {c.summary.includes("\n") && (
              <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-surface-2 p-3 text-[0.8125rem] text-text-2">
                {c.summary.slice(c.summary.indexOf("\n")).trim()}
              </p>
            )}
            {c.status === "pending" && !c.resultText ? (
              <div className="mt-3 flex gap-2">
                <button onClick={() => onDecide(c.actionId, "confirm")} className="rounded-full bg-danger px-4 py-2 text-sm font-medium text-white">
                  Confirm
                </button>
                <button onClick={() => onDecide(c.actionId, "cancel")} className="lf-sb lf-sb-app lf-sb-sm">
                  Cancel
                </button>
              </div>
            ) : (
              <p className={cn("mt-1.5 text-[0.8125rem]", c.status === "executed" ? "text-success" : c.status === "pending" ? "text-muted" : "text-text-2")}>
                {c.status === "executed"
                  ? "✓ Done"
                  : c.status === "cancelled"
                    ? "Cancelled. Nothing changed"
                    : c.status === "expired"
                      ? "Expired. Nothing changed"
                      : c.resultText}
              </p>
            )}
          </div>
        ))}
        {m.memories.map((s) => (
          <MemoryCard key={s.memoryId} s={s} onDecide={onMemory} />
        ))}
        {m.error && (
          <div className="flex gap-2 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            {m.error}
          </div>
        )}
      </div>
    </div>
  );
}

function MemoryCard({ s, onDecide }: { s: UiMemorySuggestion; onDecide: (memoryId: string, d: "keep" | "dismiss") => void }) {
  return (
    <div className="rounded-2xl bg-surface p-4 shadow-soft" aria-label="Memory suggestion">
      <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-accent">
        <Brain className="h-3.5 w-3.5" /> {s.replaces ? "Update what I remember?" : "Remember this for next time?"}
      </p>
      {s.replaces && <p className="mt-2 text-sm text-muted line-through">{s.replaces}</p>}
      <p className="mt-1 text-[0.9375rem]">{s.content}</p>
      {s.status === "proposed" ? (
        <>
          <div className="mt-3 flex gap-2">
            <button onClick={() => onDecide(s.memoryId, "keep")} className="lf-sb lf-sb-sun lf-sb-sm">
              Keep
            </button>
            <button onClick={() => onDecide(s.memoryId, "dismiss")} className="lf-sb lf-sb-app lf-sb-sm">
              Not now
            </button>
          </div>
          {s.error && <p className="mt-2 text-[0.8125rem] text-danger">{s.error}</p>}
        </>
      ) : (
        <p className={cn("mt-2 text-[0.8125rem]", s.status === "saved" ? "text-success" : "text-muted")}>
          {s.status === "saved" ? "✓ Saved to memory" : s.status === "dismissed" ? "Not saved" : "Removed from memory"}
          {" · "}
          <Link href={PLACES.memory.href} className="underline-offset-2 hover:underline">
            Manage memory
          </Link>
        </p>
      )}
    </div>
  );
}

/** "Open Work": where a change can be seen, as a real link (tools return the place as viewAt). */
function OpenLinks({ tools }: { tools: UiTool[] }) {
  const seen = new Set<string>();
  const places = tools.flatMap((t) => (t.status === "ok" && t.viewAt && isAppPath(t.viewAt) && !seen.has(t.viewAt) && !!seen.add(t.viewAt) ? [t.viewAt] : []));
  if (!places.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {places.slice(0, 3).map((href) => (
        <Link key={href} href={appHref(href)} className="lf-sb lf-sb-app lf-sb-sm">
          Open {viewAtName(href)}
        </Link>
      ))}
    </div>
  );
}

/** Every page a web search read for this answer, as small links under it. */
function SourceList({ tools }: { tools: UiTool[] }) {
  const seen = new Set<string>();
  const sources = tools.flatMap((t) => t.sources ?? []).filter((s) => !seen.has(s.url) && !!seen.add(s.url));
  if (!sources.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Sources">
      <span className="text-xs text-muted">Sources</span>
      {sources.slice(0, 8).map((s) => {
        let host = s.url;
        try {
          host = new URL(s.url).hostname.replace(/^www\./, "");
        } catch {}
        return (
          <a
            key={s.url}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title={s.title}
            className="lf-sb lf-sb-app lf-sb-xs max-w-[14rem] truncate lf-touch"
          >
            {host}
          </a>
        );
      })}
    </div>
  );
}

/** Where the thumbs-down question stands, per answer (its run), for this visit only. */
const WHY_ASKED = new Map<string, "asking" | "said">();

/** 👍 / 👎 on an answer. Logged on the run (and its skills) so weak answers can be found and fixed. */
function RateAnswer({ runId, initial, askWhy }: { runId: string; initial: 1 | -1 | null; askWhy?: boolean }) {
  const [rating, setRating] = useState(initial);
  // after a thumbs-down in this visit: one tap more for why (a fixed list, never typed words), then a short thanks
  // kept per answer for this visit, so the chat loading the answer again (right after it lands) doesn't drop the question
  const [why, setWhyState] = useState<"asking" | "said" | null>(() => WHY_ASKED.get(runId) ?? null);
  const setWhy = (w: "asking" | "said" | null) => {
    if (w) WHY_ASKED.set(runId, w);
    else WHY_ASKED.delete(runId);
    setWhyState(w);
  };
  const rate = (r: 1 | -1) => {
    const next = rating === r ? null : r;
    setRating(next);
    setWhy(askWhy && next === -1 ? "asking" : null);
    void rateRunAction(runId, next);
  };
  const say = (reason: RatingReason) => {
    setWhy("said");
    void rateRunAction(runId, -1, reason);
  };
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-2 text-muted">
      <button
        type="button"
        aria-label="Good answer"
        aria-pressed={rating === 1}
        onClick={() => rate(1)}
        className={cn("tap flex items-center justify-center rounded-full", rating === 1 && "text-accent")}
      >
        <PixelIcon name="thumbup" className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Bad answer"
        aria-pressed={rating === -1}
        onClick={() => rate(-1)}
        className={cn("tap flex items-center justify-center rounded-full", rating === -1 && "text-danger")}
      >
        <PixelIcon name="thumbdown" className="h-4 w-4" />
      </button>
      {why === "asking" && (
        <div className="flex basis-full flex-wrap items-center gap-2" role="group" aria-label="What was off?">
          <span className="text-[0.8125rem] text-text-2">What was off?</span>
          {RATING_REASONS.map((r) => (
            <button key={r} type="button" onClick={() => say(r)} className="lf-sb lf-sb-app lf-sb-sm">
              {RATING_REASON_LABELS[r]}
            </button>
          ))}
        </div>
      )}
      {why === "said" && (
        <p className="basis-full text-[0.8125rem] text-text-2" role="status">
          Got it. That helps me do better.
        </p>
      )}
    </div>
  );
}

const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
