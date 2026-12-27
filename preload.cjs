const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  updateInfo: () => ipcRenderer.sendSync("updateInfo"),
  configureUpdates: (repo, auto) =>
    ipcRenderer.sendSync("configureUpdates", repo, auto),
  checkUpdates: () => ipcRenderer.sendSync("checkUpdates"),
  emulator: ipcRenderer.sendSync("emulator"),
  vault: (key, value) => ipcRenderer.sendSync("vault", key, value),
  prefs: () => ipcRenderer.sendSync("prefs"),
  save: (k, v) => ipcRenderer.sendSync("savePref", k, v),
  snapshots: (action, id) => ipcRenderer.sendSync("snapshots", action, id),
  games: () => ipcRenderer.sendSync("games"),
  write: (rows) => ipcRenderer.sendSync("writeGames", rows),
  hardware: () => ipcRenderer.sendSync("hardware"),
});
