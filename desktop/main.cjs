const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const userData = app.getPath("userData");
fs.mkdirSync(userData, { recursive: true });
app.setPath("userData", userData);
app.setName("Vantage");
app.setAppUserModelId("com.fitnessprogresstracker.app");
const backupConfig = path.join(userData, "automatic-backup.json");
function backupTarget() {
  try { return JSON.parse(fs.readFileSync(backupConfig, "utf8")).path || null; }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}
function backupStatus() {
  const target = backupTarget();
  return { supported: true, configured: Boolean(target), name: target ? path.basename(target) : null };
}
ipcMain.handle("vantage:backup-status", () => backupStatus());
ipcMain.handle("vantage:backup-choose", async (event) => {
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: "Choose automatic backup file", defaultPath: "vantage-backup.json",
    filters: [{ name: "JSON backup", extensions: ["json"] }],
  });
  if (result.canceled || !result.filePath) return { cancelled: true };
  fs.writeFileSync(backupConfig, JSON.stringify({ path: result.filePath }), "utf8");
  return { cancelled: false, name: path.basename(result.filePath) };
});
ipcMain.handle("vantage:backup-write", (event, content) => {
  if (typeof content !== "string") throw Error("Invalid backup content.");
  const target = backupTarget();
  if (!target) return;
  const temporary = `${target}.tmp`;
  try {
    fs.writeFileSync(temporary, content, "utf8");
    fs.renameSync(temporary, target);
  } catch (error) {
    try { fs.unlinkSync(temporary); } catch (cleanup) { if (cleanup.code !== "ENOENT") console.warn("Could not remove temporary backup.", cleanup); }
    throw error;
  }
});
ipcMain.handle("vantage:backup-disable", () => {
  try { fs.unlinkSync(backupConfig); } catch (error) { if (error.code !== "ENOENT") throw error; }
});

function createWindow() {
  const entry = pathToFileURL(path.join(__dirname, "..", "dist", "index.html")).href;
  const window = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 360,
    minHeight: 540,
    title: "Vantage",
    icon: path.join(__dirname, "..", "dist", "icons", "icon.ico"),
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(console.error);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (url.split("#")[0] !== entry) event.preventDefault();
  });
  window.once("ready-to-show", () => window.show());
  window.loadURL(`${entry}#desktop-splash`);
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
