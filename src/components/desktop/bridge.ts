/**
 * What LifeFlow for Mac's shell (desktop/src/preload.cjs) gives its pages. Outside the app (a browser, a test) there is no bridge
 * and every call is a no-op, so the /desktop pages also open in a plain browser. The shell holds no business logic (ADR 0036).
 */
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
  /** Something was saved or ticked in this window (the skyling's chat or voice): the shell tells the other windows to look again at once. */
  notifyChanged(): void;
  /** Another window of the app saved something: look again now (the day box). Returns how to stop listening. */
  onChanged(listener: () => void): () => void;
};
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
  notifyChanged() {},
  onChanged: () => () => {},
};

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
