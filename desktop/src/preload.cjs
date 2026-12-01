"use strict";
const { contextBridge, ipcRenderer } = require("electron");

/** The page's few doors into the shell (src/components/desktop/bridge.ts). Nothing here reads or writes the session. */
contextBridge.exposeInMainWorld("lifeflowDesktop", {
  setInteractive: (on) => ipcRenderer.send("lf:interactive", !!on),
  moveBy: (dx, dy) => ipcRenderer.send("lf:move-by", Number(dx), Number(dy)),
  dragEnd: () => ipcRenderer.send("lf:drag-end"),
  openInBrowser: (path) => ipcRenderer.send("lf:open", String(path)),
  hide: () => ipcRenderer.send("lf:hide-me"),
  onMoment: () => () => {},
});
