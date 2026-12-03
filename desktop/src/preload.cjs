"use strict";
const { contextBridge, ipcRenderer } = require("electron");

/** The page's few doors into the shell (src/components/desktop/bridge.ts). Nothing here reads or writes the session. */
contextBridge.exposeInMainWorld("lifeflowDesktop", {
  setInteractive: (on) => ipcRenderer.send("lf:interactive", !!on),
  moveBy: (dx, dy) => ipcRenderer.send("lf:move-by", Number(dx), Number(dy)),
  dragEnd: () => ipcRenderer.send("lf:drag-end"),
  openInBrowser: (path) => ipcRenderer.send("lf:open", String(path)),
  hide: () => ipcRenderer.send("lf:hide-me"),
  armMic: () => ipcRenderer.invoke("lf:mic-arm"),
  releaseMic: () => ipcRenderer.send("lf:mic-release"),
  showMenu: () => ipcRenderer.send("lf:menu"),
  hintDue: () => ipcRenderer.invoke("lf:hint-due"),
  updateDue: () => ipcRenderer.invoke("lf:update-due"),
  onUpdateReady: (listener) => {
    const handler = () => listener();
    ipcRenderer.on("lf:update-ready", handler);
    return () => ipcRenderer.removeListener("lf:update-ready", handler);
  },
  onTalk: (listener) => {
    const handler = () => listener();
    ipcRenderer.on("lf:talk", handler);
    return () => ipcRenderer.removeListener("lf:talk", handler);
  },
  setName: (name) => ipcRenderer.send("lf:name", String(name).slice(0, 40)),
  // which way the skyling's bubble opens: told after a drop, with a short fade (the page never moves mid-drag)
  onOrient: (listener) => {
    const handler = (_e, o) => listener({ side: o?.side === "left" ? "left" : "right", vertical: o?.vertical === "down" ? "down" : "up" });
    ipcRenderer.on("lf:orient", handler);
    return () => ipcRenderer.removeListener("lf:orient", handler);
  },
  // the skyling sees your screen (owner's yes, 2026-12-02). The skyling's page: a press-and-hold calls a look, the shell hands it its one picture, and tells it when to stop.
  callLook: () => ipcRenderer.send("lf:look-call"),
  lookEnded: (id) => ipcRenderer.send("lf:look-ended", Number(id)),
  onLookStart: (listener) => {
    const handler = (_e, p) => listener(p && typeof p.image === "string" ? { image: p.image, id: Number(p.id) || 0 } : { image: "", id: 0 });
    ipcRenderer.on("lf:look-start", handler);
    return () => ipcRenderer.removeListener("lf:look-start", handler);
  },
  onLookStop: (listener) => {
    const handler = () => listener();
    ipcRenderer.on("lf:look-stop", handler);
    return () => ipcRenderer.removeListener("lf:look-stop", handler);
  },
  onLookCheer: (listener) => {
    const handler = () => listener();
    ipcRenderer.on("lf:look-cheer", handler);
    return () => ipcRenderer.removeListener("lf:look-cheer", handler);
  },
  // the look's overlay page (/desktop/look): where it sits, the lasso, its card
  lookInit: () => ipcRenderer.invoke("lf:look-init"),
  lookCircle: () => ipcRenderer.send("lf:look-circle"),
  // the skyling's page: the first look says once where the circle button is; a circled part arrives to go into the call
  circleHintDue: () => ipcRenderer.invoke("lf:circle-hint-due"),
  onLookCircled: (listener) => {
    const handler = (_e, c) => listener({ image: String(c?.image ?? ""), id: Number(c?.id) });
    ipcRenderer.on("lf:look-circled", handler);
    return () => ipcRenderer.removeListener("lf:look-circled", handler);
  },
  lookCancel: () => ipcRenderer.send("lf:look-cancel"),
  lookLasso: (points) => ipcRenderer.invoke("lf:look-lasso", points),
  lookReadDone: () => ipcRenderer.send("lf:look-read-done"),
  lookCardClosed: () => ipcRenderer.send("lf:look-card-closed"),
  lookSaved: () => ipcRenderer.send("lf:look-saved"),
  lookEnd: () => ipcRenderer.send("lf:look-end"),
  onLookStage: (listener) => {
    const handler = (_e, s) => listener(s);
    ipcRenderer.on("lf:look-stage", handler);
    return () => ipcRenderer.removeListener("lf:look-stage", handler);
  },
  // in a call: look now (one fresh picture) and point (a ring where the answer is about, the skyling beside it, then home)
  lookNow: () => ipcRenderer.invoke("lf:look-now"),
  pointAt: (p) =>
    ipcRenderer.invoke("lf:point", {
      x: Number(p?.x),
      y: Number(p?.y),
      label: typeof p?.label === "string" ? p.label.slice(0, 40) : undefined,
      reduced: !!p?.reduced,
    }),
  pointEnd: () => ipcRenderer.send("lf:point-end"),
  onPointPose: (listener) => {
    const handler = (_e, p) => listener(!!p?.on, p?.toward === "right" ? "right" : "left");
    ipcRenderer.on("lf:point-pose", handler);
    return () => ipcRenderer.removeListener("lf:point-pose", handler);
  },
  onPoint: (listener) => {
    const handler = (_e, p) =>
      listener(
        p
          ? {
              x: Number(p.x),
              y: Number(p.y),
              label: typeof p.label === "string" ? p.label : undefined,
              reduced: !!p.reduced,
              skyling: p.skyling
                ? { x: Number(p.skyling.x), y: Number(p.skyling.y), width: Number(p.skyling.width), height: Number(p.skyling.height) }
                : undefined,
            }
          : null,
      );
    ipcRenderer.on("lf:point", handler);
    return () => ipcRenderer.removeListener("lf:point", handler);
  },
  // something was saved in this window: the shell tells the others (the day box looks again at once)
  notifyChanged: () => ipcRenderer.send("lf:changed"),
  onChanged: (listener) => {
    const handler = () => listener();
    ipcRenderer.on("lf:changed", handler);
    return () => ipcRenderer.removeListener("lf:changed", handler);
  },
});
