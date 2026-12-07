"use client";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { sparks } from "@/components/skylings/sky-button";
import "@/components/skylings/skylings.css";
import { haptic } from "@/lib/haptics";

/**
 * The add control's place in the top bar (owner, 2026-12-06, "keep it up"): a 44 px control immediately left of search, shown only
 * on pages where putting something of your own is the point. It is the talk button's night twin (night-ink face, gold pixel plus, the
 * same squish, pixel sparks) and opens the add sheet (`AddSheet`, shell/add-sheet.tsx), which puts this page's own kind first.
 * `kind` is the page's own kind; the sheet never depends on it for what it can add, only for the order.
 */
export type AddKind = "today" | "todo" | "event" | "goal" | "bill" | "spend" | "school" | "shift";

/** The event the control sends and the sheet listens for. */
export const ADD_OPEN = "lf:add";
export type AddOpen = { kind: AddKind | null };

/**
 * Today, To-dos, Calendar, Goals, Money's Activity and Bills, School, Work. Not Money's first screen (it is for looking), the
 * skyling's chat (you just say it), Updates or Settings (owner's picture v7-1).
 */
export function addKindFor(pathname: string): AddKind | null {
  if (pathname === "/") return "today";
  if (pathname === "/tasks") return "todo";
  if (pathname === "/plan" || pathname === "/calendar" || pathname.startsWith("/calendar/")) return "event";
  if (pathname === "/goals") return "goal";
  if (pathname === "/finances/bills") return "bill";
  if (pathname === "/finances/transactions") return "spend";
  if (pathname === "/school" || pathname.startsWith("/school/")) return "school";
  if (pathname === "/work") return "shift";
  return null;
}

export function AddSlot({ kind }: { kind: AddKind }) {
  return (
    <button
      type="button"
      data-add-slot={kind}
      aria-label="Add"
      aria-haspopup="dialog"
      title="Add"
      onPointerDown={sparks}
      onClick={() => {
        haptic("light");
        window.dispatchEvent(new CustomEvent<AddOpen>(ADD_OPEN, { detail: { kind } }));
      }}
      className="lf-sb lf-sb-ink lf-add mr-1 shrink-0"
    >
      <PixelIcon name="plus" className="h-4 w-4" />
    </button>
  );
}
