const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("vantageDesktop", {
  backupStatus: () => ipcRenderer.invoke("vantage:backup-status"),
  backupChoose: () => ipcRenderer.invoke("vantage:backup-choose"),
  backupWrite: (content) => ipcRenderer.invoke("vantage:backup-write", content),
  backupDisable: () => ipcRenderer.invoke("vantage:backup-disable"),
});
