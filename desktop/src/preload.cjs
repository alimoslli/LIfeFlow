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
  // something was saved in this window: the shell tells the others (the day box looks again at once)
  notifyChanged: () => ipcRenderer.send("lf:changed"),
  onChanged: (listener) => {
    const handler = () => listener();
    ipcRenderer.on("lf:changed", handler);
    return () => ipcRenderer.removeListener("lf:changed", handler);
  },
});
