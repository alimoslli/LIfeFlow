/**
 * What LifeFlow for Mac's shell (desktop/src/preload.cjs) gives its pages. Outside the app (a browser, a test) there is no bridge
 * and every call is a no-op, so the /desktop pages also open in a plain browser. The shell holds no business logic (ADR 0036).
 */
import { LOOK_UNAVAILABLE_OLD_APP } from "@/lib/screen-point";

export type DesktopBridge = {
  /** The window takes the mouse (over the character or the bubble) or lets it through to what's under it. */
  setInteractive(on: boolean): void;
  /** Moves the window by this many screen pixels (dragging the character). */
  moveBy(dx: number, dy: number): void;
  /** The drag ended: the shell remembers where the window is. */
  dragEnd(): void;
  /** Opens a LifeFlow address in the person's browser (the shell never navigates a window away from its own pages). */
  openInBrowser(path: string): void;
  /** Puts this window away (it comes back from the menu bar). */
  hide(): void;
  /**
   * The person tapped the mic: the shell allows the window the microphone, once, for a few seconds, and asks macOS for access
   * the first time. Nothing else is ever allowed (not the camera, not another page). `ok` false says why in plain words.
   */
  armMic(): Promise<{ ok: boolean; reason?: string }>;
  /** The call is over: the shell ends the microphone grant now (not after its few seconds). */
  releaseMic(): void;
  /** Right-click on the skyling: the shell opens the same menu as the menu bar's sun (a hidden sun, behind the notch, is no loss). */
  showMenu(): void;
  /** True once, the first time after the first connection: the skyling then says where the rest of the menu is. */
  hintDue(): Promise<boolean>;
  /** True once, when LifeFlow for Mac has found a newer version of itself: the skyling then says so in its bubble. */
  updateDue(): Promise<boolean>;
  /** The shell found a newer version while the window was open. Returns how to stop listening. */
  onUpdateReady(listener: () => void): () => void;
  /** "Talk to <name>" in the menu bar: the shell has already armed the mic; the window starts the call. Returns how to stop listening. */
  onTalk(listener: () => void): () => void;
  /** Tells the shell the skyling's name, for the menu bar's "Talk to <name>". */
  setName(name: string): void;
  /** The skyling's page: after a drop the shell says which side of the screen it stands on and which way its bubble opens. Returns how to stop listening. */
  onOrient(listener: (o: SkylingOrient) => void): () => void;
  /** The skyling's page: a press and hold on it calls a look (the backup for ⌥ Z). */
  callLook(): void;
  /** The skyling's page: the call that a look started has ended (by itself, hung up, or stopped). */
  lookEnded(id: number): void;
  /** The skyling's page: the shell took one picture and wants the call to start with it. Returns how to stop listening. */
  onLookStart(listener: (look: { image: string; id: number }) => void): () => void;
  /** The skyling's page: ⌥ Z again or Esc: hang up now. */
  onLookStop(listener: () => void): () => void;
  /** The skyling's page: a card from the look was saved: play the star. */
  onLookCheer(listener: () => void): () => void;
  /** The look's overlay page: where things are (its size in pixels, and the skyling's corner, in the overlay's own pixels). */
  lookInit(): Promise<{ stage: LookStage; width: number; height: number; skyling: { x: number; y: number; width: number; height: number } | null } | null>;
  /** The overlay page: start drawing a loop. */
  lookCircle(): void;
  /** The overlay page: stop drawing a loop. */
  lookCancel(): void;
  /** The overlay page: the loop drawn (points in the overlay's pixels). The shell answers the circled picture (white outside the loop, long side at most 1280) and its box. */
  lookLasso(
    points: { x: number; y: number }[],
  ): Promise<{ image: string; call: boolean; area: { x: number; y: number; width: number; height: number } } | null>;
  /** The skyling's page: the first look says once, in the bubble, where "Circle part of the screen" is. */
  circleHintDue(): Promise<boolean>;
  /** The skyling's page: a part the person circled during the call, to go into the call (a picture at its own pixels). */
  onLookCircled(listener: (circled: { image: string; id: number }) => void): () => void;
  /** The overlay page: what was read is shown (a card or a plain note). */
  lookReadDone(): void;
  /** The overlay page: the card or note was closed. */
  lookCardClosed(): void;
  /** The overlay page: a card was saved. The other windows look again, and the skyling plays its star. */
  lookSaved(): void;
  /** The overlay page: end the look now. */
  lookEnd(): void;
  /** The overlay page: what the look is showing now. Returns how to stop listening. */
  onLookStage(listener: (s: { stage: LookStage }) => void): () => void;
  /**
   * The skyling's page, in a call: the call asked to look. The shell takes ONE fresh picture of the screen now (the edge glow shows while it looks, the
   * picture is held only in memory and handed over once) and answers it, or says in plain words why not. An older app answers "not available".
   */
  lookNow(): Promise<{ ok: true; image: string; id: number } | { ok: false; reason: string }>;
  /**
   * The skyling's page, in a call: show where something is in the newest picture sent into the call. x and y are 0 to 1 in that picture; the shell maps
   * them to the screen, drops a point outside it, rings the spot, and the skyling glides beside it and back. Answers at once (not when it is over).
   */
  pointAt(p: { x: number; y: number; label?: string; reduced: boolean }): Promise<{ ok: boolean; reason?: string }>;
  /** The skyling's page: the person clicked the skyling while it points: it goes home now. */
  pointEnd(): void;
  /** The skyling's page: the shell says it is pointing now (show the pointing pose, hide the bubble) or has stopped. Returns how to stop listening. */
  onPointPose(listener: (on: boolean, toward: "left" | "right") => void): () => void;
  /** The look's overlay page: draw a ring at this spot (the overlay's own pixels) with its label, or take it away (null). Returns how to stop listening. */
  onPoint(
    listener: (p: { x: number; y: number; label?: string; reduced: boolean; skyling?: { x: number; y: number; width: number; height: number } } | null) => void,
  ): () => void;
  /** Something was saved or ticked in this window (the skyling's chat or voice): the shell tells the other windows to look again at once. */
  notifyChanged(): void;
  /** Another window of the app saved something: look again now (the day box). Returns how to stop listening. */
  onChanged(listener: () => void): () => void;
};
/** Where the skyling stands: on the left half its bubble opens to its right; in the upper half the bubble opens below it. */
export type SkylingOrient = { side: "left" | "right"; vertical: "up" | "down" };
/** What a look is showing: nothing, the thin glow and a small note, the lasso being drawn, a reading, or one card. */
export type LookStage = "none" | "note" | "circling" | "reading" | "card";
/** One thing the app really earned (src/server/services/desktop-moments.ts). */
export type DesktopMoment = { id: string; kind: "star" | "sun"; size: "small" | "big"; label?: string; at: string };

declare global {
  interface Window {
    lifeflowDesktop?: DesktopBridge;
  }
}

/**
 * What an older copy of the app (installed before a call was added) answers for a call it doesn't have: nothing happens, and
 * the page never breaks. The pages are served live, so they can be newer than the app on someone's Mac.
 */
export const OLDER_APP: DesktopBridge = {
  setInteractive() {},
  moveBy() {},
  dragEnd() {},
  openInBrowser() {},
  hide() {},
  armMic: async () => ({ ok: false, reason: "Update LifeFlow for Mac to talk out loud." }),
  releaseMic() {},
  showMenu() {},
  hintDue: async () => false,
  updateDue: async () => false,
  onUpdateReady: () => () => {},
  onTalk: () => () => {},
  setName() {},
  onOrient: () => () => {},
  callLook() {},
  lookEnded(_id: number) {},
  onLookStart: () => () => {},
  onLookStop: () => () => {},
  onLookCheer: () => () => {},
  lookInit: async () => null,
  lookCircle() {},
  lookCancel() {},
  lookLasso: async () => null,
  circleHintDue: async () => false,
  onLookCircled: () => () => {},
  lookReadDone() {},
  lookCardClosed() {},
  lookSaved() {},
  lookEnd() {},
  onLookStage: () => () => {},
  lookNow: async () => ({ ok: false, reason: LOOK_UNAVAILABLE_OLD_APP }),
  pointAt: async () => ({ ok: false, reason: LOOK_UNAVAILABLE_OLD_APP }),
  pointEnd() {},
  onPointPose: () => () => {},
  onPoint: () => () => {},
  notifyChanged() {},
  onChanged: () => () => {},
};

/** True when this copy of the app can take a fresh picture on request (an older app has no `lookNow`, so its calls are not offered the look). */
export const shellCanLook = (): boolean =>
  typeof window !== "undefined" && typeof (window.lifeflowDesktop as Partial<DesktopBridge> | undefined)?.lookNow === "function";

/** Fills in what an older shell lacks, so a page never calls a missing function. */
export function withFallbacks(given: Partial<DesktopBridge>): DesktopBridge {
  const out = { ...OLDER_APP };
  for (const key of Object.keys(OLDER_APP) as (keyof DesktopBridge)[]) {
    if (typeof given[key] === "function") (out as Record<string, unknown>)[key] = given[key];
  }
  return out;
}

let filled: { from: Partial<DesktopBridge>; bridge: DesktopBridge } | null = null;
export const desktop = (): DesktopBridge | undefined => {
  if (typeof window === "undefined" || !window.lifeflowDesktop) return undefined;
  const given = window.lifeflowDesktop as Partial<DesktopBridge>;
  if (filled?.from !== given) filled = { from: given, bridge: withFallbacks(given) };
  return filled.bridge;
};
