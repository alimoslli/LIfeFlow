"use strict";

/**
 * "The skyling sees your screen" in LifeFlow for Mac (owner's yes, 2026-12-02): the whole of what the shell may be doing, as one pure
 * state machine (no Electron, no clock), so what runs and what does not is tested without a screen.
 *
 *   voice: a call with the skyling is open (⌥ Z, or pressing and holding the skyling, starts it with one picture of the screen)
 *   stage: what the overlay shows. none: nothing exists. note: the thin edge glow and the small note. circling: the lasso is being drawn.
 *          reading: the circled part is being read. card: one "Put them on your sky?" card (or one plain note) beside the circled area.
 *
 * `step(state, event)` returns the next state and the effects to run, in order. Nothing runs from the rest state except a call (⌥ Z, a
 * press on the skyling, or "Circle part of my screen" in the menu): no capture, no overlay, no timer.
 */
const REST = Object.freeze({ voice: false, stage: "none" });

/**
 * Events: call (⌥ Z or a press on the skyling), lookNow (the call asked to look), circle (menu item or the note's button), lassoDone, lassoCancel, readDone (the card is
 * ready), cardClosed, voiceEnded (the call ended by itself or was hung up), escape.
 * Effects: capture, overlay:open, overlay:close, overlay:stage:<stage>, voice:start, voice:stop, crop, drop (forget the picture).
 */
function step(state, event) {
  const s = state;
  switch (event) {
    case "call":
      // ⌥ Z again ends it (a toggle); during a card with no call, a new call replaces the card: one thing at a time
      if (s.voice) return { state: REST, effects: ["voice:stop", "drop", "overlay:close"] };
      return {
        state: { voice: true, stage: "note" },
        effects: [
          ...(s.stage === "none" ? [] : ["overlay:reset"]),
          "capture",
          ...(s.stage === "none" ? ["overlay:open"] : []),
          "overlay:stage:note",
          "voice:start",
        ],
      };
    case "lookNow":
      // the call asked to look (their words: "look at this"): ONE fresh picture now. From rest a look opens (the edge glow is the always-visible sign:
      // no picture without it) and belongs to the call that asked; during a look it is only a new picture, whatever the overlay is showing.
      if (s.stage === "none") return { state: { voice: true, stage: "note" }, effects: ["capture", "overlay:open", "overlay:stage:note"] };
      return { state: { ...s, voice: true }, effects: ["capture"] };
    case "circle":
      if (s.stage === "none") return { state: { voice: false, stage: "circling" }, effects: ["capture", "overlay:open", "overlay:stage:circling"] };
      // a circle is always cut from the screen as it is NOW (a fresh picture each time): the page may have been scrolled or changed since the
      // call began, and a crop from the old picture answered about words that were no longer there (owner, 2026-12-03)
      if (s.stage === "note" || s.stage === "card") return { state: { ...s, stage: "circling" }, effects: ["capture", "overlay:stage:circling"] };
      return { state: s, effects: [] };
    case "voiceOn":
      // a circle with no call open starts one with the circled part as its picture: the look now has a call
      return s.stage === "none" || s.voice ? { state: s, effects: [] } : { state: { ...s, voice: true }, effects: [] };
    case "lassoDone":
      return s.stage === "circling" ? { state: { ...s, stage: "reading" }, effects: ["crop", "overlay:stage:reading"] } : { state: s, effects: [] };
    case "lassoCancel":
      if (s.stage !== "circling") return { state: s, effects: [] };
      return s.voice ? { state: { ...s, stage: "note" }, effects: ["overlay:stage:note"] } : { state: REST, effects: ["drop", "overlay:close"] };
    case "readDone":
      return s.stage === "reading" ? { state: { ...s, stage: "card" }, effects: ["overlay:stage:card"] } : { state: s, effects: [] };
    case "cardClosed":
      if (s.stage !== "card" && s.stage !== "reading") return { state: s, effects: [] };
      return s.voice ? { state: { ...s, stage: "note" }, effects: ["overlay:stage:note"] } : { state: REST, effects: ["drop", "overlay:close"] };
    case "voiceEnded":
      if (!s.voice) return { state: s, effects: [] };
      // the call is over: the glow and the note leave at once; a lasso or a card in view stays until it is finished or closed (the picture is
      // dropped the moment the look is over, never kept for later)
      if (s.stage === "note") return { state: REST, effects: ["drop", "overlay:close"] };
      return { state: { ...s, voice: false }, effects: [] };
    case "escape":
      if (!s.voice && s.stage === "none") return { state: s, effects: [] };
      return { state: REST, effects: [...(s.voice ? ["voice:stop"] : []), "drop", "overlay:close"] };
    default:
      return { state: s, effects: [] };
  }
}

module.exports = { REST, step };
