"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("lifeflowConnect", {
  start: () => ipcRenderer.send("lf:connect"),
  onResult: (cb) => ipcRenderer.on("lf:connect-result", (_e, ok) => cb(!!ok)),
});
