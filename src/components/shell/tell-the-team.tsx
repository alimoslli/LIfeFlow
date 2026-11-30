"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { toast } from "@/components/ui/toaster";
import { tellTeamAction } from "@/app/(app)/tell-team-action";
import { TELL } from "@/server/hq/wording";

/**
 * "Tell the team" (owner, 2026-11-29; HQ Track 1 step 7). Rendered only for the owner (the app layout decides on the
 * server; nobody else gets this file's markup at all). A long-press of 800 ms on empty space, or the small button while
 * the address had ?hq=1 (kept for the visit; ?hq=0 hides it), opens a sheet: his words, typed or dictated by the
 * browser's own dictation (free, on the device), and a screenshot only if he picks one. What goes along is shown before he
 * sends. Nothing is captured on its own.
 *
 * The long-press never gets in the way: it starts only on empty space (not on a link, a button, a field, text, a picture,
 * the sky and its timeline, or a sheet), not within 24 px of the screen's sides (the back gesture), and a move of more
 * than 10 px, lifting the finger, a scroll or a second finger cancels it.
 */

export const HOLD_MS = 800;
const MOVE_PX = 10;
const EDGE_PX = 24;
const MAX_PICTURE = 2 * 1024 * 1024;
const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const BUTTON_KEY = "lf-hq-tell";

const NOT_EMPTY = [
  "a",
  "button",
  "input",
  "textarea",
  "select",
  "option",
  "label",
  "summary",
  "details",
  "img",
  "picture",
  "video",
  "audio",
  "svg",
  "canvas",
  "iframe",
  "dialog",
  "[contenteditable]",
  "[draggable='true']",
  "[tabindex]:not([tabindex='-1'])",
  "[role=button]",
  "[role=link]",
  "[role=slider]",
  "[role=tab]",
  "[role=menuitem]",
  "[role=checkbox]",
  "[role=switch]",
  "[role=option]",
  "[role=textbox]",
  "[role=dialog]",
  ".dc",
  "[data-dc]",
  "[data-no-hold]",
].join(",");

/** Whether a press here is on empty space: nothing to tap, select, drag or swipe. */
function emptySpace(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(NOT_EMPTY)) return false;
  // Words right under the finger are for selecting.
  for (const n of Array.from(target.childNodes)) if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) return false;
  return true;
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionCtor = new () => Recognition;
function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function themeNow(): "light" | "dark" {
  const t = document.documentElement.dataset.theme;
  if (t === "dark" || t === "light") return t;
  try {
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

/** Whether the small button shows: ?hq=1 now, or earlier in this visit (?hq=0 hides it). Read only, for rendering. */
function buttonOn(): boolean {
  const q = new URLSearchParams(window.location.search).get("hq");
  if (q === "1" || q === "0") return q === "1";
  try {
    return sessionStorage.getItem(BUTTON_KEY) === "1";
  } catch {
    return false;
  }
}
/** Remembers ?hq=1 (or forgets it on ?hq=0) for the visit. */
function rememberButton() {
  try {
    const q = new URLSearchParams(window.location.search).get("hq");
    if (q === "1") sessionStorage.setItem(BUTTON_KEY, "1");
    if (q === "0") sessionStorage.removeItem(BUTTON_KEY);
  } catch {
    // storage blocked: the button follows the address alone
  }
}
const noSubscribe = () => () => {};

export function TellTheTeam() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [picture, setPicture] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  // Read again on every page change (usePathname re-renders); never on the server.
  const button = useSyncExternalStore(noSubscribe, buttonOn, () => false);
  const canDictate = useSyncExternalStore(
    noSubscribe,
    () => recognitionCtor() !== null,
    () => false,
  );
  const [note, setNote] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [goesAlong, setGoesAlong] = useState({ size: "", theme: "light" as "light" | "dark" });
  const [pending, start] = useTransition();
  const recognizer = useRef<Recognition | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // The small button: read after each page change (the address is the browser's, never the server's).
  useEffect(() => rememberButton(), [path]);

  const show = () => {
    setGoesAlong({ size: `${window.innerWidth} x ${window.innerHeight}`, theme: themeNow() });
    setNote(null);
    setOpen(true);
  };
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  });

  // The long-press, on the whole page.
  useEffect(() => {
    let press: { x: number; y: number; id: number; timer: ReturnType<typeof setTimeout> } | null = null;
    const cancel = () => {
      if (press) clearTimeout(press.timer);
      press = null;
    };
    const swallowNextClick = () => {
      const stop = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
      };
      window.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 700);
    };
    const down = (e: PointerEvent) => {
      if (press) return cancel(); // a second finger
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.clientX < EDGE_PX || e.clientX > window.innerWidth - EDGE_PX) return;
      if (!emptySpace(e.target)) return;
      press = {
        x: e.clientX,
        y: e.clientY,
        id: e.pointerId,
        timer: setTimeout(() => {
          press = null;
          if (window.getSelection()?.toString()) return;
          if (document.querySelector("dialog[open]")) return;
          swallowNextClick();
          showRef.current();
        }, HOLD_MS),
      };
    };
    const move = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_PX) cancel();
    };
    const up = (e: PointerEvent) => {
      if (press && e.pointerId === press.id) cancel();
    };
    const opts = { passive: true, capture: true } as const;
    window.addEventListener("pointerdown", down, opts);
    window.addEventListener("pointermove", move, opts);
    window.addEventListener("pointerup", up, opts);
    window.addEventListener("pointercancel", up, opts);
    window.addEventListener("scroll", cancel, opts);
    window.addEventListener("blur", cancel);
    return () => {
      cancel();
      window.removeEventListener("pointerdown", down, opts);
      window.removeEventListener("pointermove", move, opts);
      window.removeEventListener("pointerup", up, opts);
      window.removeEventListener("pointercancel", up, opts);
      window.removeEventListener("scroll", cancel, opts);
      window.removeEventListener("blur", cancel);
    };
  }, []);

  useEffect(
    () => () => {
      recognizer.current?.stop();
    },
    [],
  );
  // His picked picture, shown from the device; the old one is let go.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const stopListening = () => recognizer.current?.stop();
  const dictate = () => {
    if (recognizer.current) return stopListening();
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = true;
    const before = words ? `${words.trimEnd()} ` : "";
    r.onresult = (e) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setWords(before + said.trimStart());
    };
    r.onend = () => {
      recognizer.current = null;
      setListening(false);
    };
    r.onerror = r.onend;
    recognizer.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      recognizer.current = null;
    }
  };

  const pick = (f: File | null) => {
    if (f && (!PICTURE_TYPES.includes(f.type) || f.size > MAX_PICTURE)) {
      setNote(TELL.badPicture);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setNote(null);
    setPicture(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  };

  const close = () => {
    stopListening();
    setOpen(false);
  };

  const send = () => {
    if (!words.trim()) return setNote(TELL.needWords);
    stopListening();
    const fd = new FormData();
    fd.set("path", path);
    const [w, h] = goesAlong.size.split(" x ");
    fd.set("width", w ?? "0");
    fd.set("height", h ?? "0");
    fd.set("theme", goesAlong.theme);
    fd.set("words", words);
    if (picture) fd.set("picture", picture);
    start(async () => {
      try {
        const r = await tellTeamAction(fd);
        if (!r.ok) return setNote(r.text);
        setWords("");
        setPicture(null);
        setPreview(null);
        if (fileRef.current) fileRef.current.value = "";
        setOpen(false);
        toast(r.text);
      } catch {
        setNote(TELL.failed);
      }
    });
  };

  return (
    <>
      {button && !open && (
        <button
          type="button"
          onClick={show}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] left-3 z-40 inline-flex h-11 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[0.8125rem] font-medium text-text shadow-soft lg:bottom-4"
        >
          <PixelIcon name="chat" className="h-4 w-4" />
          {TELL.open}
        </button>
      )}
      <Sheet open={open} onClose={close} title={TELL.title}>
        <div className="flex flex-col gap-3 px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]" data-testid="tell-the-team">
          <div className="relative">
            <textarea
              value={words}
              onChange={(e) => setWords(e.target.value)}
              placeholder={TELL.placeholder}
              aria-label={TELL.placeholder}
              rows={4}
              maxLength={1000}
              className="w-full resize-none rounded-2xl bg-surface p-3 text-[0.9375rem] text-text shadow-soft outline-none placeholder:text-text-3 focus:ring-2 focus:ring-accent"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canDictate && (
              <Button type="button" variant="secondary" size="sm" onClick={dictate} aria-pressed={listening}>
                <PixelIcon name="voice" className="h-4 w-4" />
                {listening ? TELL.listening : TELL.dictate}
              </Button>
            )}
            <Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
              <PixelIcon name="upload" className="h-4 w-4" />
              {picture ? TELL.pictureChange : TELL.picture}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label={TELL.picture}
              tabIndex={-1}
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
            />
          </div>
          {preview && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- his own picked file, shown from the device */}
              <img src={preview} alt="" className="h-16 w-auto rounded-lg shadow-soft" />
              <Button type="button" variant="ghost" size="sm" onClick={() => pick(null)}>
                {TELL.pictureDrop}
              </Button>
            </div>
          )}
          <p className="text-[0.8125rem] text-text-2" data-testid="tell-goes-along">
            {TELL.goesAlong(path, goesAlong.size, goesAlong.theme)}
          </p>
          {note && (
            <p role="alert" className="text-[0.8125rem] text-danger">
              {note}
            </p>
          )}
          <Button type="button" onClick={send} loading={pending}>
            <PixelIcon name="send" className="h-4 w-4" />
            {pending ? TELL.sending : TELL.send}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
