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
function backupName(date = new Date()) {
  return `vantage-backup-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}.json`;
}
function backupDirectory() {
  const target = backupTarget();
  if (!target) return null;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) return target;
  try { if (JSON.parse(fs.readFileSync(backupConfig, "utf8")).directory) return target; } catch (error) { if (error.code !== "ENOENT") throw error; }
  return path.dirname(target);
}
function writeBackup(directory, content) {
  const name = backupName(), target = path.join(directory, name), temporary = `${target}.tmp`;
  try {
    fs.writeFileSync(temporary, content, "utf8");
    fs.renameSync(temporary, target);
  } catch (error) {
    try { fs.unlinkSync(temporary); } catch (cleanup) { if (cleanup.code !== "ENOENT") console.warn("Could not remove temporary backup.", cleanup); }
    throw error;
  }
  pruneBackups(directory);
  return target;
}
function pruneBackups(directory) {
  const cutoff = new Date(); cutoff.setHours(0, 0, 0, 0); cutoff.setDate(cutoff.getDate() - 30);
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const match = /^vantage-backup-(\d{4}-\d{2}-\d{2})\.json$/.exec(entry.name);
    if (!entry.isFile() || !match) continue;
    const date = new Date(`${match[1]}T00:00:00`);
    if (!Number.isNaN(date.getTime()) && date < cutoff) fs.unlinkSync(path.join(directory, entry.name));
  }
}
function backupStatus() {
  const target = backupDirectory();
  return { supported: true, configured: Boolean(target), name: target ? path.basename(target) : null, directory: true };
}
ipcMain.handle("vantage:backup-status", () => backupStatus());
ipcMain.handle("vantage:backup-choose", async (event) => {
  const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title: "Choose automatic backup folder", properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled || !result.filePaths?.[0]) return { cancelled: true };
  fs.writeFileSync(backupConfig, JSON.stringify({ path: result.filePaths[0], directory: true }), "utf8");
  return { cancelled: false, name: path.basename(result.filePaths[0]) };
});
ipcMain.handle("vantage:backup-write", (event, content) => {
  if (typeof content !== "string") throw Error("Invalid backup content.");
  const directory = backupDirectory();
  if (directory) writeBackup(directory, content);
});
ipcMain.handle("vantage:backup-export", async (event, content) => {
  if (typeof content !== "string") throw Error("Invalid backup content.");
  const directory = backupDirectory();
  if (directory) { writeBackup(directory, content); return { cancelled: false }; }
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: "Export backup", defaultPath: backupName(), filters: [{ name: "JSON backup", extensions: ["json"] }],
  });
  if (result.canceled || !result.filePath) return { cancelled: true };
  fs.writeFileSync(result.filePath, content, "utf8");
  if (/^vantage-backup-\d{4}-\d{2}-\d{2}\.json$/.test(path.basename(result.filePath))) pruneBackups(path.dirname(result.filePath));
  return { cancelled: false };
});
ipcMain.handle("vantage:routine-export", async (event, filename, content) => {
  if (typeof filename !== "string" || !/^vantage-routine-[a-z0-9-]+\.json$/.test(filename) || typeof content !== "string")
    throw Error("Invalid routine file.");
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: "Export routine for sharing", defaultPath: filename, filters: [{ name: "JSON routine", extensions: ["json"] }],
  });
  if (result.canceled || !result.filePath) return { cancelled: true };
  fs.writeFileSync(result.filePath, content, "utf8");
  return { cancelled: false };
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
