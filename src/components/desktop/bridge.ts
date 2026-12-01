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
  /** Hears when the feed saw something happen (a to-do ticked, a star claimed). */
  onMoment(cb: (m: DesktopMoment) => void): () => void;
};
export type DesktopMoment = { kind: string; size: "small" | "big"; label?: string; at: string };

declare global {
  interface Window {
    lifeflowDesktop?: DesktopBridge;
  }
}

export const desktop = (): DesktopBridge | undefined => (typeof window === "undefined" ? undefined : window.lifeflowDesktop);
