const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("island", {
  onReading(callback) {
    ipcRenderer.on("island:reading", (_event, reading) => callback(reading));
  },
  toggleExpanded: () => ipcRenderer.send("island:action", "expand"),
  hide: () => ipcRenderer.send("island:action", "hide"),
  openApp: () => ipcRenderer.send("island:action", "open"),
  move: () => ipcRenderer.send("island:action", "placement"),
  nextDisplay: () => ipcRenderer.send("island:action", "display"),
  setMotionAllowed: allowed => ipcRenderer.send("island:action", allowed === true ? "motion-on" : "motion-off"),
});
