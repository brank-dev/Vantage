const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("vantageDesktop", {
  backupStatus: () => ipcRenderer.invoke("vantage:backup-status"),
  backupChoose: () => ipcRenderer.invoke("vantage:backup-choose"),
  backupWrite: (content) => ipcRenderer.invoke("vantage:backup-write", content),
  backupExport: (content) => ipcRenderer.invoke("vantage:backup-export", content),
  routineExport: (filename, content) => ipcRenderer.invoke("vantage:routine-export", filename, content),
  backupDisable: () => ipcRenderer.invoke("vantage:backup-disable"),
});
