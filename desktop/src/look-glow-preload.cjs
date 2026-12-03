"use strict";
const { contextBridge, ipcRenderer } = require("electron");

/** The glow page's few doors (look-glow.html): what the look is showing, and its two buttons. Nothing here reads anything. */
contextBridge.exposeInMainWorld("lookGlow", {
  onStage: (listener) => {
    const handler = (_e, s) => listener({ stage: String(s?.stage ?? "none"), voice: !!s?.voice, name: String(s?.name ?? "").slice(0, 40) });
    ipcRenderer.on("lf:glow-stage", handler);
    ipcRenderer.send("lf:glow-ready");
    return () => ipcRenderer.removeListener("lf:glow-stage", handler);
  },
  onPulse: (listener) => {
    const handler = () => listener();
    ipcRenderer.on("lf:glow-pulse", handler);
    return () => ipcRenderer.removeListener("lf:glow-pulse", handler);
  },
  circle: () => ipcRenderer.send("lf:glow-circle"),
  end: () => ipcRenderer.send("lf:glow-end"),
  interactive: (on) => ipcRenderer.send("lf:glow-interactive", !!on),
});
